/**
 * The room's events, oldest first, kept up to date (spec/patch/new/timeline-reading.md, "How the
 * actions work together"):
 *
 *  - `start` reads the newest page of the host's timeline cache (`read_timeline`);
 *  - live events are appended (`forward_event`);
 *  - `loadOlder` reads the page before the oldest event (`read_timeline` with `from`). When the cache
 *    has nothing older, it asks the host to fetch more (`paginate_timeline`); the host reports the
 *    end of that pagination (`notify_timeline_update`), and the read continues;
 *  - a `reset` of the cache starts over with the newest page.
 */
import type { WidgetApi } from "@matrix-widget-sdk/widget";

import { isMatrixEvent, type MatrixEvent } from "./events";

/** How many events one read asks for. */
export const PAGE_SIZE = 10;

/** The pagination status of the host's timeline cache. */
export type PaginationStatus = "idle" | "paginating" | "start_reached";

export interface TimelineSnapshot {
  /** Oldest first. */
  events: MatrixEvent[];
  pagination: PaginationStatus;
  /** Why the last read or pagination failed; cleared by the next one that works. */
  error?: string;
  /** True when every event of the room is loaded: the cache starts at the room's first event and all of it is read. */
  atStart: boolean;
}

/** What `notify_timeline_update` carries. */
interface TimelineUpdate {
  pagination?: { status: PaginationStatus; error?: unknown };
  reset?: boolean;
  decrypted?: string[];
}

export class TimelineSource {
  private state: TimelineSnapshot = { events: [], pagination: "idle", atStart: false };
  /** The last read reached the end of the cache: older events need a pagination first. */
  private cacheExhausted = false;
  /** Reads run one after the other, so their results are applied in order. */
  private queue: Promise<void> = Promise.resolve();
  private loadingOlder = false;
  private listeners = new Set<() => void>();

  constructor(private readonly api: WidgetApi) {}

  /** Registers the callbacks and reads the newest page. Call once, after the capabilities were approved. */
  async start(): Promise<void> {
    this.api.onEvent((event: unknown) => this.add(event));
    this.api.onTimelineUpdate((update: TimelineUpdate) => this.onUpdate(update));
    await this.run(() => this.readNewest());
  }

  /** The current state. The same object until something changed. */
  readonly snapshot = (): TimelineSnapshot => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Loads events older than the oldest one: from the cache, or by asking the host to paginate.
   * Does nothing while a load or a pagination is running, or when the start is reached.
   */
  readonly loadOlder = (): void => {
    if (this.loadingOlder || this.state.pagination === "paginating" || this.state.atStart) return;
    this.loadingOlder = true;
    void this.run(async () => {
      // a read that finds nothing older (the previous page ended exactly at the end of the cache)
      // paginates right away: nothing else would ask again, the reader is already at the top
      if (!this.cacheExhausted && (await this.readOlder()) > 0) return;
      await this.paginate();
    }).finally(() => (this.loadingOlder = false));
  };

  private onUpdate(update: TimelineUpdate): void {
    if (update.reset) {
      void this.run(() => this.readNewest());
      return;
    }
    if (update.pagination) {
      const { status, error } = update.pagination;
      this.set({ pagination: status, error: error === undefined ? undefined : errorText(error) });
      // the fetched events are in the cache now: read on from the oldest event
      if (status !== "paginating" && error === undefined) void this.run(async () => void (await this.readOlder()));
    }
  }

  private async readNewest(): Promise<void> {
    const before = new Set(this.state.events);
    const { events, pagination } = await this.read();
    // live events that arrived while reading and are not in the answer stay at the end
    const ids = new Set(events.map((e) => e.event_id));
    this.set({ events: [...events, ...this.state.events.filter((e) => !before.has(e) && !ids.has(e.event_id))], pagination, error: undefined });
  }

  /** Reads the page before the oldest event; resolves with the number of events it added. */
  private async readOlder(): Promise<number> {
    const before = this.state.events.length;
    const oldest = this.state.events[0];
    if (!oldest) {
      await this.readNewest();
      return this.state.events.length - before;
    }
    let page;
    try {
      page = await this.read(oldest.event_id);
    } catch (e) {
      // `m.event_not_cached`: the host dropped the event; start over with the newest page
      if (errorText(e).includes("event_not_cached")) {
        await this.readNewest();
        return this.state.events.length;
      }
      throw e;
    }
    const ids = new Set(this.state.events.map((e) => e.event_id));
    const older = page.events.filter((e) => !ids.has(e.event_id));
    this.set({ events: [...older, ...this.state.events], pagination: page.pagination, error: undefined });
    return older.length;
  }

  private async paginate(): Promise<void> {
    const answer = (await this.api.paginateTimeline(PAGE_SIZE)) as { pagination?: PaginationStatus } | PaginationStatus;
    const pagination = typeof answer === "string" ? answer : (answer.pagination ?? "paginating");
    this.set({ pagination, error: undefined });
  }

  /** One page of the cache, before `from` (or the newest), oldest first. Updates `cacheExhausted`. */
  private async read(from?: string): Promise<{ events: MatrixEvent[]; pagination: PaginationStatus }> {
    const answer = (await this.api.readTimeline({ ...(from === undefined ? {} : { from }), limit: PAGE_SIZE })) as { events: unknown[]; pagination: PaginationStatus };
    this.cacheExhausted = answer.events.length < PAGE_SIZE;
    return { events: answer.events.filter(isMatrixEvent).reverse(), pagination: answer.pagination };
  }

  /** A live event; a state event too: a change of state is a timeline event (the host forwards only the state types the widget asked for). */
  private add(event: unknown): void {
    if (!isMatrixEvent(event)) return;
    if (this.state.events.some((e) => e.event_id === event.event_id)) return;
    this.set({ events: [...this.state.events, event] });
  }

  /** Runs `task` after the ones before it; a failure becomes `error`. */
  private run(task: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(task).catch((e: unknown) => this.set({ error: errorText(e) }));
    return this.queue;
  }

  private set(patch: Partial<TimelineSnapshot>): void {
    const next = { ...this.state, ...patch };
    next.atStart = this.cacheExhausted && next.pagination === "start_reached";
    this.state = next;
    for (const listener of this.listeners) listener();
  }
}

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e !== null) {
    const { message, code, errcode } = e as Record<string, unknown>;
    return [code ?? errcode, message].filter((part) => typeof part === "string").join(": ") || JSON.stringify(e);
  }
  return String(e);
}
