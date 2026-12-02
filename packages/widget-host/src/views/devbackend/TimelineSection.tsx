/**
 * The body of the Timeline panel of the room dev tools: the filter, "Send event", "Scheduled", the
 * events newest first (a widget's pagination request at their top), "Load older events" at the end.
 * A message, sticker or image / audio goes into a thread when "Thread" holds the root's event ID;
 * the "Reply in thread" button of an event row fills it in. The RTC member form remembers the members
 * it joined as chips under "Leave", each sending its member's leave.
 * Stories `sidepanel-devbackendview--timeline*` (a widget's pagination request:
 * `sidepanel-devbackendview--timeline-pagination-requested`, `rooms-roomdevtools--one-panel`),
 * `sidepanel-roomtoolsview--timeline`, `rooms-roomdevtools--*`; the RTC member form:
 * `sidepanel-devbackendview--timeline-rtc-member*`.
 */
import { useId, useMemo, useRef, useState, type FormEvent } from "react";

import { OLDER_EVENTS_PER_LOAD, type MockedPagination, type MockedTimelineEvent, type RoomId, type RoomToolsViewModel, type ScheduledEvent } from "../../appViewModel";
import type { RawEvent } from "../../session";
import { useDispatch } from "../env";
import { previewOf } from "../helpers";
import { Button, Check, Field, Icon, IconButton, Json, Toggle } from "../ui/atoms";
import { FormError, JsonArea, parseJsonObject, pretty } from "../ui/forms";
import { Compose, DelayRow, Front, NO_DELAY, PanelTools, UserId, delayOf, timeOf, useNow, type FormMenuItem } from "./parts";
import type { RoomBoxMode } from "./RoomBox";

type SendForm = RoomToolsViewModel["sendForm"];
type NewEvent = Pick<MockedTimelineEvent, "type" | "sender" | "content">;

const FORMS: FormMenuItem<SendForm>[] = [
  { form: "message", label: "Message" },
  { form: "sticker", label: "Sticker" },
  { form: "rtcMember", label: "RTC member" },
  { form: "media", label: "Image / audio" },
  { form: "raw", label: "Raw JSON", group: true },
];

/** How many events the list renders at first, and per "Show more". */
const PAGE = 100;
/** How many messages "Resolve" offers to generate when the widget gave no number. */
const DEFAULT_PAGINATION_EVENTS = 20;

interface Props {
  /** "account": a real room: the sender is the account (read-only), "Scheduled" lists what was scheduled here, older events can be loaded. */
  mode: RoomBoxMode;
  roomId: RoomId;
  sendForm: SendForm;
  /** The events of the room, oldest first (`RoomTimeline.events`); the list shows them newest first. */
  events: RawEvent[];
  /** `RoomTimeline.atStart`: there is nothing older to load. */
  atStart: boolean;
  loadingOlder: boolean;
  scheduled: ScheduledEvent[];
  /** DevBackend: the pagination of the room's timeline cache; a widget's request is resolved here. */
  pagination?: MockedPagination;
  /** The default sender (DevBackend), or the only one (account). */
  userId?: string;
  /** Suggestions for the sender field. */
  members: string[];
}

const keyOf = (event: RawEvent, index: number) => (typeof event.event_id === "string" ? event.event_id : `#${index}`);

/** The forms that can send into a thread. */
const THREADED: SendForm[] = ["message", "sticker", "media"];

/**
 * The thread "Reply in thread" on this event continues: the root of a thread reply, else the event
 * itself. None for an event without an ID and for a state event.
 */
function threadRootFor(event: RawEvent): string | undefined {
  if (typeof event.event_id !== "string" || event.state_key !== undefined) return undefined;
  const relation = event.content?.["m.relates_to"] as Record<string, unknown> | undefined;
  return relation?.rel_type === "m.thread" && typeof relation.event_id === "string" ? relation.event_id : event.event_id;
}

/** The characters of a random member ID: letters and digits, without 0, O, 1 and I. 256 is a multiple of its length. */
const MEMBER_ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** A new member ID for the RTC member form: `DEV` and 5 cryptographically random characters (MSC4143). */
const randomMemberId = () => "DEV" + Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => MEMBER_ID_CHARS[b % MEMBER_ID_CHARS.length]).join("");

const RTC_MEMBER = "org.matrix.msc4143.rtc.member";
/** MSC4143 "Joining a slot" / "Leaving a slot"; a slot id is `{application type}#{id}`. */
const rtcMemberContent = (id: string, slot: string, join: boolean) => ({
  slot_id: slot,
  member: { id, membership: join ? "join" : "leave" },
  ...(join ? { application: { type: slot.split("#")[0] || "m.call" } } : {}),
  sticky_key: id,
});

/** A member the RTC member form joined: one per sender and member ID, with the slot of its last join. */
interface RtcDevice {
  userId: string;
  memberId: string;
  slotId: string;
}
const sameDevice = (a: RtcDevice, b: RtcDevice) => a.userId === b.userId && a.memberId === b.memberId;
const localpartOf = (userId: string) => (userId.indexOf(":") > 0 ? userId.slice(userId.startsWith("@") ? 1 : 0, userId.indexOf(":")) : userId);

/** The `m.relates_to` of a thread reply; the reply fallback points at the root (the latest event of the thread is not looked up). */
const threadRelation = (root: string) => ({ rel_type: "m.thread", event_id: root, is_falling_back: true, "m.in_reply_to": { event_id: root } });

export function TimelineSection({ mode, roomId, sendForm, events, atStart, loadingOlder, scheduled, pagination, userId = "", members }: Props) {
  const dispatch = useDispatch();
  const senders = useId();
  const threadField = useId();
  const memberIdField = useId();
  const leaveLabel = useId();
  const account = mode === "account";

  const [draft, setDraft] = useState(() => ({
    sender: userId,
    /** The root event ID of the thread to send into; empty: the main timeline. */
    thread: "",
    body: "",
    stickerBody: "",
    stickerUrl: "",
    /** `member.id` and `sticky_key`: the same for a join and its leave, new for every join (MSC4143). */
    rtcMemberId: randomMemberId(),
    rtcSlotId: "m.call#ROOM",
    rtcJoined: true,
    msgtype: "m.image",
    mediaUrl: "",
    mediaBody: "",
    raw: pretty({ type: "m.room.message", sender: userId, content: { msgtype: "m.text", body: "" } }),
  }));
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));
  const [delay, setDelay] = useState(NO_DELAY);
  const [error, setError] = useState<string>();
  /** The members the RTC member form joined and has not sent the leave of (view state: forgotten with the panel or room). */
  const [devices, setDevices] = useState<RtcDevice[]>([]);
  const bodyRef = useRef<HTMLInputElement>(null);

  /** The event of the shown form, or what is wrong with the draft. */
  const build = (): NewEvent | string => {
    const event = buildEvent();
    const root = draft.thread.trim();
    if (typeof event === "string" || !root || !THREADED.includes(sendForm)) return event;
    if (!root.startsWith("$")) return "The thread root must be an event ID ($…).";
    return { ...event, content: { ...event.content, "m.relates_to": threadRelation(root) } };
  };
  const buildEvent = (): NewEvent | string => {
    const sender = account ? userId : draft.sender.trim();
    const mxc = (url: string) => url.trim().startsWith("mxc://");
    if (sendForm === "raw") {
      const parsed = parseJsonObject(draft.raw);
      if ("error" in parsed) return parsed.error;
      const { type, sender: rawSender = userId, content } = parsed.value;
      if (typeof type !== "string" || !type) return 'The event needs a "type".';
      if (typeof rawSender !== "string" || !rawSender) return 'The event needs a "sender".';
      if (typeof content !== "object" || content === null || Array.isArray(content)) return 'The event needs a "content" object.';
      return { type, sender: rawSender, content: content as Record<string, unknown> };
    }
    if (!sender) return "The sender is missing.";
    switch (sendForm) {
      case "message":
        return draft.body ? { type: "m.room.message", sender, content: { msgtype: "m.text", body: draft.body } } : "The body is missing.";
      case "sticker":
        return mxc(draft.stickerUrl) ? { type: "m.sticker", sender, content: { body: draft.stickerBody, url: draft.stickerUrl.trim(), info: {} } } : "The URL must be an mxc:// URI.";
      case "rtcMember": {
        const id = draft.rtcMemberId.trim();
        const slot = draft.rtcSlotId.trim();
        if (!id) return "The member ID is missing.";
        if (!slot) return "The slot ID is missing.";
        return { type: RTC_MEMBER, sender, content: rtcMemberContent(id, slot, draft.rtcJoined) };
      }
      case "media":
        return mxc(draft.mediaUrl) ? { type: "m.room.message", sender, content: { msgtype: draft.msgtype, body: draft.mediaBody, url: draft.mediaUrl.trim() } } : "The URL must be an mxc:// URI.";
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const event = build();
    const delayed = delayOf(delay);
    const problem = typeof event === "string" ? event : delayed.error;
    setError(problem);
    if (problem || typeof event === "string") return;
    // TODO-FINDING devbackend-delayed-sender - the form offers any sender, but the DevBackend only schedules a delayed event for its own user (the backend's `sendDelayedEvent` sends as the user); another sender is refused and shown as a toast. Options: disable the sender field while "Delayed" is on, or allow it in the backend.
    dispatch({ type: "roomTools/sendEvent", roomId, event, ...(delayed.delayMs === undefined ? {} : { delayMs: delayed.delayMs }) });
    if (sendForm === "rtcMember") {
      // Remembered when sent, not when confirmed: a refused join leaves a chip, whose leave is harmless.
      const device = { userId: event.sender, memberId: draft.rtcMemberId.trim(), slotId: draft.rtcSlotId.trim() };
      if (draft.rtcJoined) {
        setDevices((ds) => (ds.some((d) => sameDevice(d, device)) ? ds.map((d) => (sameDevice(d, device) ? device : d)) : [...ds, device]));
        set({ rtcMemberId: randomMemberId() });
      } else if (delayed.delayMs === undefined) {
        setDevices((ds) => ds.filter((d) => !sameDevice(d, device)));
      }
    }
  };
  /** A chip of the RTC member form: the leave of its member as its user; sent now, the chip goes, scheduled, it stays. */
  const leave = (device: RtcDevice) => {
    const delayed = delayOf(delay);
    setError(delayed.error);
    if (delayed.error) return;
    const event = { type: RTC_MEMBER, sender: device.userId, content: rtcMemberContent(device.memberId, device.slotId, false) };
    dispatch({ type: "roomTools/sendEvent", roomId, event, ...(delayed.delayMs === undefined ? {} : { delayMs: delayed.delayMs }) });
    if (delayed.delayMs === undefined) setDevices((ds) => ds.filter((d) => !sameDevice(d, device)));
  };
  const selectForm = (form: SendForm) => {
    setError(undefined);
    dispatch({ type: "roomTools/setSendForm", form });
  };
  /** "Reply in thread": the thread in the form, which opens on a form that can send into it, the body focused. */
  const replyInThread = (root: string) => {
    set({ thread: root });
    setOpen(true);
    if (!THREADED.includes(sendForm)) selectForm("message");
    // After the form is rendered (it may just have opened).
    setTimeout(() => bodyRef.current?.focus());
  };

  const now = useNow(scheduled.some((s) => s.scheduledAt !== undefined && s.scheduledAt + s.delayMs > Date.now()));
  const due = (s: ScheduledEvent) => {
    const left = s.scheduledAt === undefined ? 0 : s.scheduledAt + s.delayMs - now;
    return left > 0 ? { text: `${(left / 1000).toFixed(1)} s`, title: `Sent in ${(left / 1000).toFixed(1)} s` } : { text: `${s.delayMs / 1000} s`, title: `${s.delayMs / 1000} s delay` };
  };

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<string>();
  const [limit, setLimit] = useState(PAGE);
  // TODO-FINDING devbackend-timeline-not-virtualized - the list renders the newest 100 events and a "Show more" button instead of a virtualized list.
  const newest = useMemo(() => events.map((event, i) => ({ key: keyOf(event, i), event })).reverse(), [events]);
  const f = filter.trim().toLowerCase();
  // String(): the event may come from a homeserver, which may send anything.
  const matching = useMemo(() => (f ? newest.filter(({ event }) => String(event.type).toLowerCase().includes(f) || String(event.sender ?? "").toLowerCase().includes(f)) : newest), [newest, f]);
  const shown = matching.slice(0, limit);
  const loadOlder = () => {
    if (loadingOlder) return;
    setLimit(events.length + OLDER_EVENTS_PER_LOAD);
    dispatch({ type: "room/loadOlderEvents", roomId });
  };

  return (
    <>
      <PanelTools label="Filter events by type or sender" placeholder="Filter by type or sender" filter={filter} onFilter={setFilter} shown={matching.length} total={newest.length} />
      <div className="rdt-body">
        <Compose name="Send event" open={open} onOpen={setOpen} forms={FORMS} active={sendForm} onSelect={selectForm}>
          <form className="form" aria-label="Send event" onSubmit={submit}>
            {sendForm === "raw" ? (
              <JsonArea label="Event (JSON)" tall value={draft.raw} onChange={(raw) => set({ raw })} />
            ) : account ? (
              <Field label="Sender">
                <input className="input mono" readOnly aria-readonly="true" value={userId} />
              </Field>
            ) : (
              <>
                <Field label="Sender">
                  <input className="input mono" list={senders} value={draft.sender} onChange={(e) => set({ sender: e.target.value })} />
                </Field>
                <datalist id={senders}>
                  {members.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </>
            )}
            {THREADED.includes(sendForm) && (
              // The markup of `Field`, with the clear button outside the label (it would be part of the field's name).
              <div className="field">
                <label className="field-l" htmlFor={threadField}>
                  Thread
                </label>
                <span className="rdt-thread">
                  <input id={threadField} className="input mono" placeholder="Root event ID, empty: main timeline" value={draft.thread} onChange={(e) => set({ thread: e.target.value })} />
                  {draft.thread && <IconButton icon="x" title="Clear thread (main timeline)" className="xs" onClick={() => set({ thread: "" })} />}
                </span>
              </div>
            )}
            {sendForm === "message" && (
              <Field label="Body">
                <input ref={bodyRef} className="input" placeholder="Message text" value={draft.body} onChange={(e) => set({ body: e.target.value })} />
              </Field>
            )}
            {sendForm === "sticker" && (
              <>
                <Field label="Body">
                  <input ref={bodyRef} className="input" value={draft.stickerBody} onChange={(e) => set({ stickerBody: e.target.value })} />
                </Field>
                <Field label="MXC URL">
                  <input className="input mono" placeholder="mxc://dev.local/…" value={draft.stickerUrl} onChange={(e) => set({ stickerUrl: e.target.value })} />
                </Field>
              </>
            )}
            {sendForm === "rtcMember" && (
              <>
                {/* The markup of `Field`, with the button outside the label (it would be part of the field's name). */}
                <div className="field">
                  <label className="field-l" htmlFor={memberIdField}>
                    Member ID
                  </label>
                  <span className="rdt-member-id">
                    <input id={memberIdField} className="input mono" value={draft.rtcMemberId} onChange={(e) => set({ rtcMemberId: e.target.value })} />
                    <IconButton icon="refresh" title="New random member ID" className="xs" onClick={() => set({ rtcMemberId: randomMemberId() })} />
                  </span>
                </div>
                <Field label="Slot ID">
                  <input className="input mono" value={draft.rtcSlotId} onChange={(e) => set({ rtcSlotId: e.target.value })} />
                </Field>
                {devices.length > 0 && (
                  <div className="field rdt-joined">
                    <span className="field-l" id={leaveLabel}>
                      Leave
                    </span>
                    <div className="rdt-members" role="group" aria-labelledby={leaveLabel}>
                      {devices.map((d) => {
                        const who = `member ${d.memberId} (${d.userId}, ${d.slotId})`;
                        return (
                          <button
                            key={`${d.userId} ${d.memberId}`}
                            type="button"
                            className="chip sm rdt-member"
                            title={delay.on ? `Schedule the leave of ${who} in ${delay.ms} ms` : `Send the leave of ${who}`}
                            aria-label={`${delay.on ? "Schedule leave" : "Leave"} ${localpartOf(d.userId)} ${d.memberId}`}
                            data-user-id={d.userId}
                            data-member-id={d.memberId}
                            onClick={() => leave(d)}
                          >
                            <Icon name={delay.on ? "clock" : "logout"} size={11} />
                            <span>{localpartOf(d.userId)}</span>
                            <b>{d.memberId}</b>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="inline-row">
                  <Toggle on={draft.rtcJoined} label="Joined" onChange={(rtcJoined) => set({ rtcJoined })} />
                  <span>{draft.rtcJoined ? "Joined" : "Left"}</span>
                </div>
              </>
            )}
            {sendForm === "media" && (
              <>
                <Field label="Message type">
                  <select className="input mono" value={draft.msgtype} onChange={(e) => set({ msgtype: e.target.value })}>
                    <option value="m.image">m.image</option>
                    <option value="m.audio">m.audio</option>
                  </select>
                </Field>
                <Field label="MXC URL">
                  <input className="input mono" placeholder="mxc://dev.local/…" value={draft.mediaUrl} onChange={(e) => set({ mediaUrl: e.target.value })} />
                </Field>
                <Field label="Body">
                  <input ref={bodyRef} className="input" placeholder="File name or caption" value={draft.mediaBody} onChange={(e) => set({ mediaBody: e.target.value })} />
                </Field>
              </>
            )}
            <FormError error={error} />
            <DelayRow delay={delay} onChange={setDelay} labels={sendForm === "rtcMember" ? (draft.rtcJoined ? { now: "Join", delayed: "Schedule join" } : { now: "Leave", delayed: "Schedule leave" }) : undefined} />
          </form>
        </Compose>

        <div className="rdt-list">
          {scheduled.length > 0 && (
            <>
              <div className="dt-sub" title={account ? "Only the delayed events you scheduled here: the homeserver does not list the others." : undefined}>
                <span>Scheduled</span>
              </div>
              <div role="list" aria-label="Scheduled events">
                {scheduled.map((s) => {
                  const when = due(s);
                  return (
                    <div key={s.delayId} className="msg" role="listitem" data-delay-id={s.delayId}>
                      <div className="msg-h rdt-sched">
                        <span className="rdt-due" title={when.title}>
                          <Icon name="clock" size={11} />
                          {when.text}
                        </span>
                        <Front className="rdt-t" text={s.type} />
                        <span className="rdt-p">{[s.stateKey !== undefined ? `state · ${s.stateKey || "(empty key)"}` : "timeline", s.restarts ? `${s.restarts} restart${s.restarts === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}</span>
                        <span className="rdt-acts">
                          {(
                            [
                              ["send", "send", "Send now"],
                              ["restart", "refresh", "Restart"],
                              ["cancel", "x", "Cancel"],
                            ] as const
                          ).map(([update, icon, label]) => (
                            <button key={update} type="button" className="dt-ib" title={label} aria-label={label} onClick={() => dispatch({ type: "roomTools/updateScheduled", roomId, delayId: s.delayId, update })}>
                              <Icon name={icon} size={12} />
                            </button>
                          ))}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <div className="dt-sub">
            <span>Events</span>
          </div>
          {pagination?.requested && (
            // A new request (another limit) starts with its own default.
            <PaginationRequest key={pagination.requested.limit ?? "none"} roomId={roomId} limit={pagination.requested.limit} />
          )}
          <div role="list" aria-label="Timeline events">
            {shown.map(({ key, event }) => {
              const isOpen = expanded === key;
              const timestamp = Number(event.origin_server_ts);
              const preview = previewOf(event.content ?? {});
              const root = threadRootFor(event);
              return (
                <div key={key} className={`msg ${isOpen ? "open" : ""}`} role="listitem">
                  <div className="msg-h rdt-row">
                    <button type="button" className="rdt-x" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? undefined : key)}>
                      <Icon name={isOpen ? "chevDown" : "chevRight"} size={11} />
                      <Front className="rdt-t" text={String(event.type)} />
                      <span className={`rdt-p ${preview.startsWith("{") ? "mono" : ""}`}>{preview}</span>
                      {typeof event.sender === "string" && <UserId id={event.sender} />}
                      <span className="msg-time">{timeOf(Number.isFinite(timestamp) ? timestamp : undefined)}</span>
                    </button>
                    {root && (
                      <button type="button" className="dt-ib" title={`Reply in thread (root ${root})`} aria-label="Reply in thread" onClick={() => replyInThread(root)}>
                        <Icon name="thread" size={12} />
                      </button>
                    )}
                  </div>
                  {isOpen && (
                    <div className="msg-b">
                      <pre className="code">
                        <Json value={event} />
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {matching.length === 0 && <p className="dt-empty">{newest.length ? "No event matches the filter." : "No events yet. Every event of the room is listed here, newest first."}</p>}
          {shown.length < matching.length && (
            <div className="msg">
              <button type="button" className="msg-h rdt-more" onClick={() => setLimit(limit + PAGE)}>
                Show more
              </button>
            </div>
          )}
          {shown.length === matching.length && !atStart && (
            <div className="msg">
              <button type="button" className="msg-h rdt-more" aria-disabled={loadingOlder || undefined} onClick={loadOlder}>
                {loadingOlder ? "Loading older events…" : "Load older events"}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * DevBackend: a widget asked for older events (`paginate_timeline`) and waits, in a row at the top of
 * the events. "Resolve" generates the messages before the oldest event and tells the widgets.
 */
function PaginationRequest({ roomId, limit }: { roomId: RoomId; limit?: number }) {
  const dispatch = useDispatch();
  const [count, setCount] = useState(String(limit ?? DEFAULT_PAGINATION_EVENTS));
  const [startReached, setStartReached] = useState(false);
  const [error, setError] = useState<string>();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(count);
    if (count.trim() === "" || !Number.isInteger(n) || n < 0 || n > 1000) {
      setError("A whole number from 0 to 1000.");
      return;
    }
    setError(undefined);
    dispatch({ type: "mock/resolvePagination", roomId, count: n, startReached });
  };
  return (
    <div className="msg">
      <form
        className="msg-h rdt-pag"
        aria-label="Pagination request"
        title="A widget waits for older events. “Resolve” adds this many random messages before the oldest event and tells the widgets."
        onSubmit={submit}
      >
        <Icon name="clock" size={12} />
        <span className="rdt-t">paginate_timeline</span>
        <span className="muted">{limit === undefined ? "no number given" : `${limit} requested`}</span>
        <span className="sp" />
        <input className="input sm mono narrow" aria-label="Messages to generate" type="number" min={0} max={1000} step={1} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
        <label>
          <Check on={startReached} label="Start reached" onChange={setStartReached} />
          Start reached
        </label>
        <Button kind="primary" sm type="submit">
          Resolve
        </Button>
      </form>
      <FormError error={error} />
    </div>
  );
}
