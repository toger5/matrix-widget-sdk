/**
 * The timeline view model: what the widget shows, as a flat list of items, built from the room's
 * events by a pure function (`buildTimeline`).
 *
 * Every item has a `kind` and `raw_events`: all events that have an impact on the item (the event
 * itself, its edits, the replies of a thread, …), in timeline order. A date separator has none.
 * An event this model does not understand yet becomes a `raw` item.
 *
 * Built in three steps:
 *  1. Grouping: events that only add to something else are collected there instead of becoming
 *     items of their own: RTC member events into calls (`calls.ts`), edits (`m.replace`) on the
 *     edited event, thread replies (`m.thread`) on the thread's root. A relation whose target is
 *     not loaded is ignored, so the event stays an item of its own.
 *  2. Items: each remaining event becomes the item of the first kind that accepts it: an
 *     `m.room.message` is `media` (image, video, audio, file), `gallery` (MSC4274) or `message`, by
 *     its msgtype (edits applied); an `m.sticker` is `sticker`; anything else is `raw`. Messages
 *     and stickers carry their media in `MessageFields` (`media`, `gallery`), so a thread root or
 *     reply shows it too. Groups add items where their events are: a thread root becomes
 *     `thread_start` and its `thread_tail` stands where the last reply was sent; a call gets
 *     `call_started` at its first member event and `call` after its last. Both ends move down
 *     with every new event of their group.
 *  3. Date separators before the first item of every (local) day.
 */
import { type Call, type CallState, collectCalls, type OccupancyPoint } from "./calls";
import { type MatrixEvent, relation } from "./events";
import { GALLERY_MSGTYPES, galleryItemsOf, MEDIA_MSGTYPES, type MediaFields, mediaOf } from "./media";

export type { MediaFields } from "./media";

export interface TimelineViewModel {
  timelineItems: TimelineItem[];
}

export type TimelineItem = RawItem | MessageItem | MediaItem | GalleryItem | StickerItem | DateItem | ThreadStartItem | ThreadTailItem | CallStartedItem | CallItem;
export type TimelineItemKind = TimelineItem["kind"];

interface ItemBase {
  /** Unique in the list, stable while the item exists (React key). */
  key: string;
  raw_events: MatrixEvent[];
}

/** An event this model has no kind for (yet): shown as it is. */
export interface RawItem extends ItemBase {
  kind: "raw";
  event_id: string;
  type: string;
  sender: string;
  timestamp: number;
}

/**
 * What a message shows, also used for thread roots and replies. A sticker in a thread (root or
 * reply) has these fields too: `msgtype` `"m.sticker"` (its event type, not a real msgtype),
 * `message_body` its description, `media` its image.
 */
export interface MessageFields {
  event_id: string;
  sender: string;
  timestamp: number;
  msgtype: string;
  /** The body of the latest edit, or of the message itself (of media: the file name or the caption; of a gallery: its caption). */
  message_body: string;
  /** Whether `message_body` comes from an edit. */
  edited: boolean;
  /** The media of an image, video, audio or file message (edits applied), or of a sticker; `undefined` for any other. */
  media: MediaFields | undefined;
  /** The items of a gallery (MSC4274, `itemtypes`, edits applied), in order; `undefined` for any other message. */
  gallery: MediaFields[] | undefined;
}

/** An `m.room.message`, with its edits applied. `raw_events`: the message, then its edits. */
export interface MessageItem extends ItemBase, MessageFields {
  kind: "message";
}

/**
 * An image, video, audio or file message (msgtype `m.image`, `m.video`, `m.audio`, `m.file`), its
 * edits applied. `message_body` is its `body`: the file name, or the caption (`media`).
 * `raw_events`: the message, then its edits.
 */
export interface MediaItem extends ItemBase, MessageFields {
  kind: "media";
  media: MediaFields;
  gallery: undefined;
}

/**
 * An image collection (MSC4274: msgtype `m.gallery`, unstable `dm.filament.gallery`), its edits
 * applied. `raw_events`: the message, then its edits.
 */
export interface GalleryItem extends ItemBase, MessageFields {
  kind: "gallery";
  /** The gallery's caption (`body`); may be empty. */
  caption: string;
  /** The media, in order (`itemtypes`); the same list as `gallery`. */
  items: MediaFields[];
  gallery: MediaFields[];
  media: undefined;
}

/** An `m.sticker` event: `body` describes it. `raw_events`: the event. */
export interface StickerItem extends ItemBase {
  kind: "sticker";
  event_id: string;
  sender: string;
  timestamp: number;
  body: string;
  media: MediaFields;
}

/** Separates the items of two days. `date` is the local day, `YYYY-MM-DD`. */
export interface DateItem extends ItemBase {
  kind: "date";
  date: string;
}

/**
 * A message (or sticker) that has thread replies, with its media (`media`, `gallery`) like a media
 * or gallery item. `raw_events`: the root, then its edits.
 */
export interface ThreadStartItem extends ItemBase, MessageFields {
  kind: "thread_start";
  reply_count: number;
}

/**
 * The end of a thread, where its last reply was sent (never above its `thread_start`).
 * `raw_events`: the replies and their edits.
 */
export interface ThreadTailItem extends ItemBase {
  kind: "thread_tail";
  thread_root_id: string;
  reply_count: number;
  /** When the last reply was sent: the tail's place in the timeline. */
  timestamp: number;
  /** The newest reply, edits applied, with its media; `undefined` when it is no (readable) message or sticker. */
  latest_reply: MessageFields | undefined;
  /** The thread's root, edits applied, with its media. */
  root: MessageFields;
  /** The replies that are messages or stickers, oldest first, edits applied, with their media (a reply without body counts in `reply_count` only). */
  replies: MessageFields[];
  /** Who replied, each user once, the most recent replier first. */
  participants: string[];
}

/** Where a call began: its first loaded member event. `raw_events`: that event. */
export interface CallStartedItem extends ItemBase {
  kind: "call_started";
  slot_id: string;
  application: string | undefined;
  /** Who sent the first member event. */
  sender: string;
  timestamp: number;
}

/**
 * A call (MatrixRTC session), where its last member event was sent (never above its
 * `call_started`). `raw_events`: all member events of the call, in timestamp order.
 */
export interface CallItem extends ItemBase {
  kind: "call";
  slot_id: string;
  application: string | undefined;
  /** `finished`; `ongoing` (members still joined); `loading` (its start is older than the loaded events). */
  state: CallState;
  started_at: number;
  /** When the call ended; `undefined` while it is ongoing. */
  ended_at: number | undefined;
  /** `ended_at - started_at`; `undefined` while ongoing (it grows: count from `started_at`). For a `loading` call only the loaded part. */
  duration_ms: number | undefined;
  /** User ids of the members. */
  participants: string[];
  /** User ids joined now, in the order they appear; empty once the call ended. */
  active_participants: string[];
  /** Users joined now (after the newest loaded member event); 0 once the call ended. */
  active_users: number;
  /** Devices joined now; 0 once the call ended. A device is `member.device_id` when named, otherwise one membership (`calls.ts`). */
  active_devices: number;
  /** Users the call had. */
  total_users: number;
  /** Devices the call had. */
  total_devices: number;
  /** Users joined over time, a step at every change from `started_at` on; ends with 0 at `ended_at`, or (ongoing) with the last change (`calls.ts`). */
  occupancy: OccupancyPoint[];
  /** When the last member event was sent: the item's place in the timeline. */
  timestamp: number;
}

/** Events that change another event, collected per target (step 1). */
interface Related {
  /** Edits of an event, by event id of the edited event. */
  edits: Map<string, MatrixEvent[]>;
  /** Thread replies, by event id of the root. */
  threads: Map<string, MatrixEvent[]>;
}

/** Builds the view model. `events` are in timeline order, oldest first. */
export function buildTimeline(events: MatrixEvent[]): TimelineViewModel {
  const index = new Map(events.map((e, i) => [e.event_id, i]));
  const calls = collectCalls(events);
  const inCall = new Set(calls.flatMap((call) => call.events));
  const { related, main } = collectRelations(events.filter((e) => !inCall.has(e)));

  // the items that follow the event at each index of `events`
  const placed: TimelineItem[][] = events.map(() => []);
  for (const event of main) placed[index.get(event.event_id)!].push(itemOf(event, related));
  for (const [rootId, replies] of related.threads) {
    const rootIndex = index.get(rootId)!;
    const root = events[rootIndex];
    // a root that is no message has no thread items: its replies are part of its `raw` item
    if (messageFields(root, [])) placed[Math.max(rootIndex, index.get(replies.at(-1)!.event_id)!)].push(threadTail(root, related));
  }
  for (const call of calls) {
    const positions = call.events.map((e) => index.get(e.event_id)!);
    placed[Math.min(...positions)].push(callStarted(call));
    placed[Math.max(...positions)].push(callItem(call));
  }
  return { timelineItems: withDateSeparators(placed.flat()) };
}

// Step 1: relations

function collectRelations(events: MatrixEvent[]): { related: Related; main: MatrixEvent[] } {
  const byId = new Map(events.map((e) => [e.event_id, e]));
  const related: Related = { edits: new Map(), threads: new Map() };
  const main: MatrixEvent[] = [];
  for (const event of events) {
    const rel = relation(event);
    const target = rel && byId.get(rel.event_id);
    if (rel && target && rel.rel_type === "m.replace" && isValidEdit(event, target)) {
      push(related.edits, target.event_id, event);
    } else if (rel && target && rel.rel_type === "m.thread") {
      push(related.threads, target.event_id, event);
    } else {
      main.push(event);
    }
  }
  return { related, main };
}

/** An edit counts only if it comes from the sender of the edited event and is of the same type (spec: "Validity of replacement events"). */
function isValidEdit(edit: MatrixEvent, target: MatrixEvent): boolean {
  return edit.sender === target.sender && edit.type === target.type && edit.state_key === undefined && target.state_key === undefined;
}

function push<K, T>(map: Map<K, T[]>, key: K, value: T): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

// Step 2: items

/** The item of an event of the main timeline. */
function itemOf(event: MatrixEvent, related: Related): TimelineItem {
  const edits = related.edits.get(event.event_id) ?? [];
  const message = messageFields(event, edits);
  const replies = related.threads.get(event.event_id);
  if (message && replies) return { kind: "thread_start", key: event.event_id, raw_events: [event, ...edits], ...message, reply_count: replies.length };
  if (message) {
    const base = { key: event.event_id, raw_events: [event, ...edits] };
    if (message.msgtype === STICKER && message.media) {
      const { event_id, sender, timestamp, message_body, media } = message;
      return { kind: "sticker", key: event.event_id, raw_events: [event], event_id, sender, timestamp, body: message_body, media };
    }
    if (message.media) return { kind: "media", ...base, ...message, media: message.media, gallery: undefined };
    if (message.gallery) return { kind: "gallery", ...base, ...message, caption: message.message_body, items: message.gallery, gallery: message.gallery, media: undefined };
    return { kind: "message", ...base, ...message };
  }
  return rawItem(event, edits, replies ?? []);
}

function callStarted(call: Call): CallStartedItem {
  const first = call.events[0];
  return { kind: "call_started", key: `call_started:${first.event_id}`, raw_events: [first], slot_id: call.slot_id, application: call.application, sender: first.sender, timestamp: call.started_at };
}

function callItem(call: Call): CallItem {
  return {
    kind: "call",
    key: `call:${call.events[0].event_id}`,
    raw_events: call.events,
    slot_id: call.slot_id,
    application: call.application,
    state: call.state,
    started_at: call.started_at,
    ended_at: call.ended_at,
    duration_ms: call.ended_at === undefined ? undefined : call.ended_at - call.started_at,
    participants: call.participants,
    active_participants: call.active_participants,
    active_users: call.active_users,
    active_devices: call.active_devices,
    total_users: call.total_users,
    total_devices: call.total_devices,
    occupancy: call.occupancy,
    timestamp: Math.max(...call.events.map((e) => e.origin_server_ts)),
  };
}

function rawItem(event: MatrixEvent, edits: MatrixEvent[], replies: MatrixEvent[]): RawItem {
  return {
    kind: "raw",
    key: event.event_id,
    raw_events: [event, ...edits, ...replies],
    event_id: event.event_id,
    type: event.type,
    sender: event.sender,
    timestamp: event.origin_server_ts,
  };
}

/** The `msgtype` of a sticker's `MessageFields` (its event type; stickers have no msgtype). */
const STICKER = "m.sticker";

/**
 * The fields of a message with its edits applied and its media (`media` of an image, video, audio
 * or file, `gallery` of an MSC4274 gallery), or of a sticker (`msgtype` `"m.sticker"`, its
 * description as `message_body`, `media`); `undefined` when `event` is neither (no body, a sticker
 * without `url`, a state event, another type).
 */
function messageFields(event: MatrixEvent, edits: MatrixEvent[]): MessageFields | undefined {
  if (event.state_key !== undefined) return undefined;
  const fields = { event_id: event.event_id, sender: event.sender, timestamp: event.origin_server_ts };
  if (event.type === STICKER) {
    const media = mediaOf(event.content, "m.image");
    if (!media?.url) return undefined;
    return { ...fields, msgtype: STICKER, message_body: media.filename, edited: false, media, gallery: undefined };
  }
  if (event.type !== "m.room.message" || !bodyOf(event.content)) return undefined;
  const { content, edited } = shownContent(event, edits);
  const { msgtype, body } = bodyOf(content)!;
  return {
    ...fields,
    msgtype,
    message_body: body,
    edited,
    media: MEDIA_MSGTYPES.includes(msgtype) ? mediaOf(content, msgtype) : undefined,
    gallery: GALLERY_MSGTYPES.includes(msgtype) ? galleryItemsOf(content) : undefined,
  };
}

/** The content a message shows: `m.new_content` of its latest edit when that has a `msgtype` and `body`, otherwise its own. */
function shownContent(event: MatrixEvent, edits: MatrixEvent[]): { content: Record<string, unknown>; edited: boolean } {
  const latest = latestEdit(edits)?.content["m.new_content"];
  return bodyOf(latest) ? { content: latest as Record<string, unknown>, edited: true } : { content: event.content, edited: false };
}

function bodyOf(content: unknown): { msgtype: string; body: string } | undefined {
  if (typeof content !== "object" || content === null) return undefined;
  const { msgtype, body } = content as Record<string, unknown>;
  return typeof msgtype === "string" && typeof body === "string" ? { msgtype, body } : undefined;
}

/** The edit that wins: the newest `origin_server_ts`, ties broken by the greater event id (spec: "Applying m.new_content"). */
function latestEdit(edits: MatrixEvent[]): MatrixEvent | undefined {
  return edits.reduce<MatrixEvent | undefined>((best, e) => {
    if (!best) return e;
    if (e.origin_server_ts !== best.origin_server_ts) return e.origin_server_ts > best.origin_server_ts ? e : best;
    return e.event_id > best.event_id ? e : best;
  }, undefined);
}

function threadTail(root: MatrixEvent, related: Related): ThreadTailItem {
  const replies = related.threads.get(root.event_id)!;
  const latest = replies.at(-1)!;
  return {
    kind: "thread_tail",
    key: `thread_tail:${root.event_id}`,
    raw_events: replies.flatMap((reply) => [reply, ...(related.edits.get(reply.event_id) ?? [])]),
    thread_root_id: root.event_id,
    reply_count: replies.length,
    timestamp: latest.origin_server_ts,
    latest_reply: messageFields(latest, related.edits.get(latest.event_id) ?? []),
    root: messageFields(root, related.edits.get(root.event_id) ?? [])!,
    replies: replies.flatMap((reply) => messageFields(reply, related.edits.get(reply.event_id) ?? []) ?? []),
    participants: [...new Set(replies.map((reply) => reply.sender).reverse())],
  };
}

// Step 3: date separators

function withDateSeparators(items: TimelineItem[]): TimelineItem[] {
  const result: TimelineItem[] = [];
  let day: string | undefined;
  for (const item of items) {
    const timestamp = timestampOf(item);
    if (timestamp !== undefined) {
      const itemDay = localDay(timestamp);
      if (itemDay !== day) result.push({ kind: "date", key: `date:${item.key}`, raw_events: [], date: itemDay });
      day = itemDay;
    }
    result.push(item);
  }
  return result;
}

/** The time an item stands at in the timeline. */
function timestampOf(item: TimelineItem): number | undefined {
  switch (item.kind) {
    case "raw":
    case "message":
    case "media":
    case "gallery":
    case "sticker":
    case "thread_start":
    case "thread_tail":
    case "call_started":
    case "call":
      return item.timestamp;
    case "date":
      return undefined;
  }
}

/**
 * The id of the event an item stands for (the debug badge copies it): the message, sticker or
 * unknown event itself; the first member event of `call_started`; the latest reply of a
 * `thread_tail`; the latest member event of a `call` (where it sits). `undefined` for a `date`.
 */
export function eventIdOf(item: TimelineItem): string | undefined {
  switch (item.kind) {
    case "raw":
    case "message":
    case "media":
    case "gallery":
    case "sticker":
    case "thread_start":
      return item.event_id;
    case "call_started":
      return item.raw_events[0]?.event_id;
    case "thread_tail":
      return item.latest_reply?.event_id;
    case "call":
      return item.raw_events.reduce<MatrixEvent | undefined>((latest, e) => (latest && latest.origin_server_ts > e.origin_server_ts ? latest : e), undefined)?.event_id;
    case "date":
      return undefined;
  }
}

/** `YYYY-MM-DD` of the local day of a timestamp. */
export function localDay(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
