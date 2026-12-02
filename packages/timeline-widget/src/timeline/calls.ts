/**
 * MatrixRTC calls from `m.rtc.member` events (MSC4143). A call is a session: the time during which
 * one or more members are joined to the same slot without a break ("Sessions"). Members are told
 * apart by their member id (`member.id`, also the `sticky_key`), which is new for every join.
 *
 * A member is the 4-uple of MSC4354's ephemeral map: room (one room here), sender, event type and
 * member id (`sticky_key`). Two users with the same member id are two members, and nobody can end
 * another user's membership.
 *
 * A member counts with one membership: its first join and the first leave after it (in timestamp
 * order), with the updates in between (a refresh is a join with the same member id). Every other
 * event of the member is ignored and stays a `raw` item: a second leave, a leave older than the
 * join (it arrived late), a join after the leave (a member id is new for every join). A member
 * with no loaded join counts with its first leave only: a loose end.
 *
 * Per slot, these events are walked in timestamp order, keeping the set of joined members: a join
 * to an empty slot starts a call, the leave that empties it ends the call.
 *
 * Users are senders; a device is `member.device_id` of the sender when the events name it (older
 * MSC4143 drafts and matrix-js-sdk do; the current draft does not), otherwise the membership: a
 * device that rejoins with a new member id then counts as a second device.
 *
 * A call's `state`:
 *  - `loading`: its start is not loaded. A member with a leave but no loaded join was joined
 *    before the oldest loaded event, so the call goes on from there; older events may change it.
 *  - `ongoing`: members are still joined after the newest loaded event.
 *  - `finished`: every join has its leave.
 *
 * Legacy member events (`org.matrix.msc3401.call.member`, as Element Call sent them before
 * MSC4143) are state events, one per device: the state key (`_@user:server_DEVICE`) is the member,
 * a content with `application`, `call_id`, `device_id`, … is a join, an empty content a leave. They
 * make the same calls: the slot is `<application>#<call_id>`, an empty `call_id` (a room call) is
 * `ROOM`, so `m.call#ROOM` like a room call of MSC4143 members, and members of both formats meet in
 * one call. Their state key comes back with every join of the device, so a join after a leave is a
 * new membership (for the rule above). The older form with every device of a user in one event
 * (`memberships` list) is not read.
 *
 * Not taken into account (yet): whether the slot (`m.rtc.slot`) is open, and the end of a
 * membership by its sticky duration (legacy: `expires`) running out.
 */
import type { MatrixEvent } from "./events";

/** The member event types: stable and MSC4143's unstable one. */
export const RTC_MEMBER_TYPES = ["m.rtc.member", "org.matrix.msc4143.rtc.member"];

/** The legacy member event type: a state event per device. */
export const LEGACY_RTC_MEMBER_TYPES = ["org.matrix.msc3401.call.member"];

export type CallState = "finished" | "ongoing" | "loading";

export interface Call {
  slot_id: string;
  /** `application.type` of the first join that names one. */
  application: string | undefined;
  /** Every member event of the call, in timestamp order. */
  events: MatrixEvent[];
  state: CallState;
  /** When the first loaded member event of the call was sent. */
  started_at: number;
  /** When the leave that ended the call was sent; `undefined` while the call is ongoing. */
  ended_at: number | undefined;
  /** User ids of the members, in the order they appear. */
  participants: string[];
  /** User ids joined after the newest loaded event of the call, in the order they appear; empty once it ended. */
  active_participants: string[];
  /** Users (senders) joined after the newest loaded event of the call; 0 once it ended. */
  active_users: number;
  /** Devices joined after the newest loaded event of the call; 0 once it ended. */
  active_devices: number;
  /** Users the call had: `participants.length`. */
  total_users: number;
  /** Devices the call had. */
  total_devices: number;
  /**
   * How many users (senders) were joined over time: a step at every change, oldest first. The first
   * point is `started_at` (with the users joined before the oldest loaded event for a `loading` call);
   * a call that ended ends with `{ t: ended_at, users: 0 }`, an ongoing one with its last change.
   */
  occupancy: OccupancyPoint[];
}

/** From `t` on (until the next point), `users` users were joined. */
export interface OccupancyPoint {
  t: number;
  users: number;
}

interface Membership {
  /** Who: sender, event type and member id (MSC4354's ephemeral map key). */
  key: string;
  /** The member id: `sticky_key` / `member.id`, or the state key of a legacy event. */
  id: string;
  /** A legacy state event: a join after a leave is a new membership. */
  legacy: boolean;
  /** `undefined` when the event does not name it (a leave with nothing but the sticky key). */
  slot: string | undefined;
  join: boolean;
  application: string | undefined;
  /** `member.device_id` (or `device_id`), when the event names it. */
  device_id: string | undefined;
}

/** What a member event says, or `undefined` when it is none or has no member id. */
export function membershipOf(event: MatrixEvent): Membership | undefined {
  if (LEGACY_RTC_MEMBER_TYPES.includes(event.type)) return legacyMembershipOf(event);
  if (!RTC_MEMBER_TYPES.includes(event.type) || event.state_key !== undefined) return undefined;
  const content = event.content;
  const member = object(content.member);
  const id = string(content.sticky_key) ?? string(content.msc4354_sticky_key) ?? string(member.id);
  if (!id) return undefined;
  // a join unless it says otherwise: `member.membership: "leave"`, or a content with nothing but the
  // sticky key (how clients without `membership` leave; the host's `eventText.ts` reads it the same way)
  const onlyKey = Object.keys(content).every((key) => key === "sticky_key" || key === "msc4354_sticky_key");
  return { key: [event.sender, event.type, id].join("\u0000"), id, legacy: false, slot: string(content.slot_id), join: !onlyKey && member.membership !== "leave", application: string(object(content.application).type), device_id: string(member.device_id) ?? string(content.device_id) };
}

/** A legacy member state event (see above), or `undefined` for its `memberships` form. */
function legacyMembershipOf(event: MatrixEvent): Membership | undefined {
  const id = event.state_key;
  const content = event.content;
  if (!id || Array.isArray(content.memberships)) return undefined;
  const join = Object.keys(content).length > 0;
  const application = string(content.application) ?? string(object(content.application).type);
  const callId = typeof content.call_id === "string" ? content.call_id : "";
  return {
    key: [event.sender, event.type, id].join("\u0000"),
    id,
    legacy: true,
    // a leave (empty content) names no slot: it is the slot of the member's join
    slot: join ? `${application ?? "m.call"}#${callId === "" ? "ROOM" : callId}` : undefined,
    join,
    application,
    device_id: string(content.device_id),
  };
}

/** Legacy members reuse their state key for every join: a join after a leave gets a key of its own. */
function splitLegacyRejoins(entries: Entry[]): Entry[] {
  const generation = new Map<Entry, number>();
  const byMember = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (!entry.membership.legacy) continue;
    const list = byMember.get(entry.membership.key);
    if (list) list.push(entry);
    else byMember.set(entry.membership.key, [entry]);
  }
  for (const list of byMember.values()) {
    let n = 0;
    let left = false;
    for (const entry of [...list].sort((a, b) => a.event.origin_server_ts - b.event.origin_server_ts)) {
      if (entry.membership.join && left) n++;
      left = !entry.membership.join;
      generation.set(entry, n);
    }
  }
  return entries.map((entry) => (generation.has(entry) ? { ...entry, membership: { ...entry.membership, key: `${entry.membership.key}\u0000${generation.get(entry)}` } } : entry));
}

/** The calls of `events` (in timeline order), oldest first. Member events that do not count (see above) belong to no call. */
export function collectCalls(events: MatrixEvent[]): Call[] {
  const memberships = splitLegacyRejoins(
    events.flatMap((event) => {
      const membership = membershipOf(event);
      return membership ? [{ event, membership }] : [];
    }),
  );
  // an event without a slot belongs to the slot of the member's other events
  const slotOfMember = new Map(memberships.flatMap(({ membership: m }) => (m.slot === undefined ? [] : [[m.key, m.slot] as const])));
  const bySlot = new Map<string, Entry[]>();
  for (const { event, membership } of memberships) {
    const slot = membership.slot ?? slotOfMember.get(membership.key) ?? "";
    const list = bySlot.get(slot);
    if (list) list.push({ event, membership });
    else bySlot.set(slot, [{ event, membership }]);
  }
  const calls = [...bySlot.entries()].flatMap(([slot, list]) => sessions(slot, list));
  return calls.sort((a, b) => a.started_at - b.started_at);
}

type Entry = { event: MatrixEvent; membership: Membership };

/**
 * The events that count, per member: from the first join to the first leave after it, or the first
 * leave of a member without a join (`loose`). `entries` are in timestamp order.
 */
function memberships(entries: Entry[]): { counted: Entry[]; loose: Set<string> } {
  const byMember = new Map<string, Entry[]>();
  for (const entry of entries) {
    const list = byMember.get(entry.membership.key);
    if (list) list.push(entry);
    else byMember.set(entry.membership.key, [entry]);
  }
  const counted = new Set<Entry>();
  const loose = new Set<string>();
  for (const [key, list] of byMember) {
    const join = list.findIndex((e) => e.membership.join);
    if (join === -1) {
      counted.add(list[0]);
      loose.add(key);
      continue;
    }
    const leave = list.findIndex((e, i) => i > join && !e.membership.join);
    for (const entry of list.slice(join, leave === -1 ? undefined : leave + 1)) counted.add(entry);
  }
  return { counted: entries.filter((e) => counted.has(e)), loose };
}

function sessions(slot: string, list: Entry[]): Call[] {
  // stable: events with the same timestamp keep their timeline order
  const { counted: sorted, loose } = memberships([...list].sort((a, b) => a.event.origin_server_ts - b.event.origin_server_ts));
  // the device of each membership: named by any of its events, or the membership itself
  const deviceOf = new Map<string, string>();
  for (const { event, membership } of sorted) {
    if (membership.device_id && !deviceOf.has(membership.key)) deviceOf.set(membership.key, `${event.sender}\u0000${membership.device_id}`);
  }
  const device = (entry: Entry) => deviceOf.get(entry.membership.key) ?? entry.membership.key;

  // the joined memberships; those with a leave but no loaded join were joined before the oldest loaded event
  const joined = new Map(sorted.filter((e) => loose.has(e.membership.key)).map((e) => [e.membership.key, e]));
  const calls: Call[] = [];
  let current: Call | undefined;
  let devices = new Set<string>();
  const start = (at: number, loading: boolean): Call => {
    devices = new Set([...joined.values()].map(device));
    const participants = [...new Set([...joined.values()].map((e) => e.event.sender))];
    const users = new Set([...joined.values()].map((e) => e.event.sender)).size;
    return {
      slot_id: slot,
      application: undefined,
      events: [],
      state: loading ? "loading" : "ongoing",
      started_at: at,
      ended_at: undefined,
      participants,
      active_participants: [],
      active_users: 0,
      active_devices: 0,
      total_users: 0,
      total_devices: 0,
      occupancy: [{ t: at, users }],
    };
  };
  if (joined.size > 0) current = start(sorted[0].event.origin_server_ts, true);

  for (const entry of sorted) {
    const { event, membership } = entry;
    // only joins open a call: every counted leave follows its join, or belongs to the loading call
    current ??= start(event.origin_server_ts, false);
    current.events.push(event);
    if (!current.participants.includes(event.sender)) current.participants.push(event.sender);
    current.application ??= membership.application;
    if (membership.join) joined.set(membership.key, entry);
    else joined.delete(membership.key);
    devices.add(device(entry));
    const active = new Set([...joined.values()].map((e) => e.event.sender));
    current.active_participants = current.participants.filter((user) => active.has(user));
    current.active_users = active.size;
    current.active_devices = new Set([...joined.values()].map(device)).size;
    current.total_users = current.participants.length;
    current.total_devices = devices.size;
    step(current.occupancy, event.origin_server_ts, active.size);
    if (joined.size === 0) {
      current.ended_at = event.origin_server_ts;
      if (current.state !== "loading") current.state = "finished";
      calls.push(current);
      current = undefined;
    }
  }
  if (current) calls.push(current);
  return calls;
}

/** Adds a step: replaces a point at the same time, and drops one that changes nothing. */
function step(points: OccupancyPoint[], t: number, users: number) {
  if (points.at(-1)?.t === t) points.pop();
  if (points.at(-1)?.users !== users) points.push({ t, users });
}

const object = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const string = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);
