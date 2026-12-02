import { describe, expect, it } from "vitest";

import type { MatrixEvent } from "./events";
import { buildTimeline, type CallItem, eventIdOf, type TimelineItem } from "./viewModel";

/** Local noon of a day in November 2026, plus `minutes`: independent of the time zone the tests run in. */
const at = (day: number, minutes = 0) => new Date(2026, 10, day, 12, minutes).getTime();

let counter = 0;
const event = (fields: Partial<MatrixEvent> & { content: Record<string, unknown> }): MatrixEvent => ({
  event_id: `$e${++counter}`,
  type: "m.room.message",
  sender: "@alice:example.org",
  origin_server_ts: at(27),
  ...fields,
});
const message = (body: string, fields: Partial<MatrixEvent> = {}, relatesTo?: Record<string, unknown>) =>
  event({ ...fields, content: { msgtype: "m.text", body, ...(relatesTo && { "m.relates_to": relatesTo }) } });
const edit = (target: MatrixEvent, body: string, fields: Partial<MatrixEvent> = {}) =>
  event({
    sender: target.sender,
    ...fields,
    content: { msgtype: "m.text", body: `* ${body}`, "m.new_content": { msgtype: "m.text", body }, "m.relates_to": { rel_type: "m.replace", event_id: target.event_id } },
  });
const reply = (root: MatrixEvent, body: string, fields: Partial<MatrixEvent> = {}) => message(body, fields, { rel_type: "m.thread", event_id: root.event_id });

/** The items without date separators. */
const items = (events: MatrixEvent[]) => buildTimeline(events).timelineItems.filter((i) => i.kind !== "date");
const kinds = (list: TimelineItem[]) => list.map((i) => i.kind);
const ids = (item: TimelineItem) => item.raw_events.map((e) => e.event_id);

describe("message", () => {
  it("is an item with the message's fields", () => {
    const m = message("hello", { origin_server_ts: at(27, 5) });
    expect(items([m])).toEqual([
      { kind: "message", key: m.event_id, raw_events: [m], event_id: m.event_id, sender: "@alice:example.org", timestamp: at(27, 5), msgtype: "m.text", message_body: "hello", edited: false },
    ]);
  });

  it("collapses its edits and shows the latest one", () => {
    const m = message("helo");
    const e1 = edit(m, "hello", { origin_server_ts: at(27, 1) });
    const e2 = edit(m, "hello!", { origin_server_ts: at(27, 2) });
    const [item] = items([m, e2, e1]); // timeline order does not decide, the timestamp does
    expect(item).toMatchObject({ kind: "message", message_body: "hello!", edited: true });
    expect(ids(item)).toEqual([m.event_id, e2.event_id, e1.event_id]);
  });

  it("breaks a timestamp tie between edits by the greater event id", () => {
    const m = message("a");
    const e1 = edit(m, "b", { event_id: "$b", origin_server_ts: at(27, 1) });
    const e2 = edit(m, "c", { event_id: "$c", origin_server_ts: at(27, 1) });
    expect(items([m, e2, e1])[0]).toMatchObject({ message_body: "c" });
  });

  it("ignores an edit by someone else, which stays an item of its own", () => {
    const m = message("mine");
    const foreign = edit(m, "yours", { sender: "@mallory:example.org" });
    const list = items([m, foreign]);
    expect(list[0]).toMatchObject({ kind: "message", message_body: "mine", edited: false });
    expect(list).toHaveLength(2);
  });

  it("keeps an edit whose target is not loaded as an item of its own", () => {
    const orphan = event({ content: { msgtype: "m.text", body: "* x", "m.new_content": { msgtype: "m.text", body: "x" }, "m.relates_to": { rel_type: "m.replace", event_id: "$unknown" } } });
    expect(kinds(items([orphan]))).toEqual(["message"]);
  });
});

describe("raw", () => {
  it("is every event the model has no kind for", () => {
    const reaction = event({ type: "m.reaction", content: {} });
    const redacted = event({ content: {} });
    expect(items([reaction, redacted])).toMatchObject([
      { kind: "raw", type: "m.reaction", raw_events: [reaction] },
      { kind: "raw", type: "m.room.message", raw_events: [redacted] },
    ]);
  });
});

describe("date separators", () => {
  it("come before the first item of every day and have no raw events", () => {
    const list = buildTimeline([message("a", { origin_server_ts: at(26) }), message("b", { origin_server_ts: at(26, 30) }), message("c", { origin_server_ts: at(27) })]).timelineItems;
    expect(kinds(list)).toEqual(["date", "message", "message", "date", "message"]);
    expect(list[0]).toMatchObject({ date: "2026-11-26", raw_events: [] });
    expect(list[3]).toMatchObject({ date: "2026-11-27", raw_events: [] });
  });

  it("have unique keys even when the days go back and forth", () => {
    const list = buildTimeline([message("a", { origin_server_ts: at(26) }), message("b", { origin_server_ts: at(27) }), message("c", { origin_server_ts: at(26) })]).timelineItems;
    const keys = list.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("count a thread tail on the day of its last reply", () => {
    const root = message("root", { origin_server_ts: at(26) });
    const sameDay = buildTimeline([root, reply(root, "same day", { origin_server_ts: at(26, 30) })]).timelineItems;
    expect(kinds(sameDay)).toEqual(["date", "thread_start", "thread_tail"]);
    const nextDay = buildTimeline([root, reply(root, "next day", { origin_server_ts: at(27) })]).timelineItems;
    expect(kinds(nextDay)).toEqual(["date", "thread_start", "date", "thread_tail"]);
  });
});

describe("threads", () => {
  it("turn the root into thread_start and put thread_tail, with the replies, where the last reply was sent", () => {
    const root = message("root");
    const r1 = reply(root, "first", { sender: "@bob:example.org" });
    const between = message("in the main timeline");
    const r2 = reply(root, "second", { sender: "@carol:example.org", origin_server_ts: at(27, 9) });
    const after = message("after the thread");
    const list = items([root, r1, between, r2, after]);
    expect(kinds(list)).toEqual(["thread_start", "message", "thread_tail", "message"]);
    expect(list[0]).toMatchObject({ message_body: "root", reply_count: 2, raw_events: [root] });
    expect(list[2]).toMatchObject({
      key: `thread_tail:${root.event_id}`,
      thread_root_id: root.event_id,
      reply_count: 2,
      timestamp: at(27, 9),
      latest_reply: { sender: "@carol:example.org", message_body: "second" },
    });
    expect(ids(list[2])).toEqual([r1.event_id, r2.event_id]);
  });

  it("move the tail down with every new reply, keeping its key", () => {
    const root = message("root");
    const r1 = reply(root, "first");
    const m1 = message("one");
    const m2 = message("two");
    const before = items([root, r1, m1, m2]);
    expect(kinds(before)).toEqual(["thread_start", "thread_tail", "message", "message"]);
    const r2 = reply(root, "second");
    const after = items([root, r1, m1, m2, r2]);
    expect(kinds(after)).toEqual(["thread_start", "message", "message", "thread_tail"]);
    expect(after[3].key).toBe(before[1].key);
  });

  it("do not move the tail for an edit of a reply", () => {
    const root = message("root");
    const r = reply(root, "repyl");
    const m = message("between");
    const list = items([root, r, m, edit(r, "reply")]);
    expect(kinds(list)).toEqual(["thread_start", "thread_tail", "message"]);
    expect(list[1]).toMatchObject({ latest_reply: { message_body: "reply", edited: true } });
  });

  it("keep the tail below its root when a reply comes first in the timeline", () => {
    const root = message("root");
    const early = reply(root, "early");
    const list = items([early, root]);
    expect(kinds(list)).toEqual(["thread_start", "thread_tail"]);
  });

  it("collapse edits of the root into thread_start and edits of replies into thread_tail", () => {
    const root = message("rot");
    const rootEdit = edit(root, "root");
    const r = reply(root, "repyl", { sender: "@bob:example.org" });
    const replyEdit = edit(r, "reply");
    const list = items([root, r, rootEdit, replyEdit]);
    expect(kinds(list)).toEqual(["thread_start", "thread_tail"]);
    expect(list[0]).toMatchObject({ message_body: "root", edited: true });
    expect(ids(list[0])).toEqual([root.event_id, rootEdit.event_id]);
    expect(list[1]).toMatchObject({ latest_reply: { message_body: "reply", edited: true } });
    expect(ids(list[1])).toEqual([r.event_id, replyEdit.event_id]);
  });

  it("leave a reply whose root is not loaded in the main timeline", () => {
    const r = message("orphan", {}, { rel_type: "m.thread", event_id: "$unknown" });
    expect(kinds(items([r]))).toEqual(["message"]);
  });

  it("list the tail's replies oldest first, each with its edits applied", () => {
    const root = message("root");
    const r1 = reply(root, "first", { sender: "@bob:example.org" });
    const r2 = reply(root, "secnod", { sender: "@carol:example.org" });
    const r3 = reply(root, "third", { sender: "@bob:example.org" });
    const tail = items([root, r1, r2, r3, edit(r2, "second")]).find((i) => i.kind === "thread_tail")!;
    expect(tail).toMatchObject({
      replies: [
        { event_id: r1.event_id, message_body: "first", edited: false },
        { event_id: r2.event_id, message_body: "second", edited: true },
        { event_id: r3.event_id, message_body: "third", edited: false },
      ],
    });
  });

  it("count a reply without body in reply_count but not in replies", () => {
    const root = message("root");
    const r1 = reply(root, "first");
    const bodyless = event({ content: { "m.relates_to": { rel_type: "m.thread", event_id: root.event_id } } });
    const tail = items([root, r1, bodyless]).find((i) => i.kind === "thread_tail")!;
    expect(tail).toMatchObject({ reply_count: 2, latest_reply: undefined });
    expect(tail.kind === "thread_tail" && tail.replies.map((r) => r.event_id)).toEqual([r1.event_id]);
  });

  it("name every replier once, the most recent first", () => {
    const root = message("root");
    const list = items([
      root,
      reply(root, "1", { sender: "@bob:example.org" }),
      reply(root, "2", { sender: "@carol:example.org" }),
      reply(root, "3", { sender: "@bob:example.org" }),
      reply(root, "4", { sender: "@dave:example.org" }),
    ]);
    expect(list.find((i) => i.kind === "thread_tail")).toMatchObject({ participants: ["@dave:example.org", "@bob:example.org", "@carol:example.org"] });
  });

  it("give the tail its root with the root's edits applied", () => {
    const root = message("rot");
    const list = items([root, reply(root, "reply"), edit(root, "root")]);
    expect(list.find((i) => i.kind === "thread_tail")).toMatchObject({ root: { event_id: root.event_id, message_body: "root", edited: true } });
  });
});

describe("calls", () => {
  const SLOT = "m.call#ROOM";
  /** An MSC4143 member event of member `id`, sent at `minute` past noon on the 27th. */
  const member = (id: string, membership: "join" | "leave", minute: number, fields: Partial<MatrixEvent> & { slot?: string } = {}) => {
    const { slot = SLOT, ...rest } = fields;
    return event({
      type: "org.matrix.msc4143.rtc.member",
      origin_server_ts: at(27, minute),
      ...rest,
      content: { slot_id: slot, member: { id, membership }, sticky_key: id, ...(membership === "join" && { application: { type: "m.call" } }) },
    });
  };
  const bob = { sender: "@bob:example.org" };
  const calls = (list: TimelineItem[]) => list.filter((i) => i.kind === "call");

  it("make a finished call of overlapping members, from the first join to the last leave", () => {
    const events = [member("a", "join", 0), member("b", "join", 5, bob), member("a", "leave", 10), member("b", "leave", 20, bob)];
    const list = items(events);
    expect(kinds(list)).toEqual(["call_started", "call"]);
    expect(list[0]).toMatchObject({ slot_id: SLOT, application: "m.call", sender: "@alice:example.org", timestamp: at(27, 0), raw_events: [events[0]] });
    expect(list[1]).toMatchObject({
      state: "finished",
      started_at: at(27, 0),
      ended_at: at(27, 20),
      duration_ms: 20 * 60_000,
      participants: ["@alice:example.org", "@bob:example.org"],
      timestamp: at(27, 20),
    });
    expect(ids(list[1])).toEqual(events.map((e) => e.event_id));
  });

  it("put call_started at the first member event and call after the last one, moving down with new member events", () => {
    const join = member("a", "join", 0);
    const m1 = message("during the call", { origin_server_ts: at(27, 1) });
    const leave = member("a", "leave", 2);
    const m2 = message("after the call", { origin_server_ts: at(27, 3) });
    expect(kinds(items([join, m1, leave, m2]))).toEqual(["call_started", "message", "call", "message"]);
    expect(kinds(items([join, m1]))).toEqual(["call_started", "call", "message"]);
  });

  it("are separate when nobody is joined in between", () => {
    const list = items([member("a", "join", 0), member("a", "leave", 5), member("b", "join", 10, bob), member("b", "leave", 15, bob)]);
    expect(kinds(list)).toEqual(["call_started", "call", "call_started", "call"]);
    expect(calls(list).map((c) => c.kind === "call" && c.participants)).toEqual([["@alice:example.org"], ["@bob:example.org"]]);
  });

  it("are ongoing while a member has not left, without an end or duration", () => {
    const [call] = calls(items([member("a", "join", 0), member("b", "join", 5, bob), member("a", "leave", 10)]));
    expect(call).toMatchObject({ state: "ongoing", ended_at: undefined, duration_ms: undefined, started_at: at(27, 0) });
  });

  it("are loading when a member leaves whose join is not loaded", () => {
    const [call] = calls(items([member("b", "join", 5, bob), member("a", "leave", 10), member("b", "leave", 20, bob)]));
    expect(call).toMatchObject({ state: "loading", started_at: at(27, 5), ended_at: at(27, 20), duration_ms: 15 * 60_000 });
  });

  it("stay loading, not ongoing, when both ends are open", () => {
    const list = items([member("b", "join", 5, bob), member("a", "leave", 10)]);
    expect(calls(list)).toHaveLength(1);
    expect(calls(list)[0]).toMatchObject({ state: "loading", ended_at: undefined, duration_ms: undefined });
  });

  it("become finished once the older events with the join are loaded", () => {
    const join = member("a", "join", 0);
    const leave = member("a", "leave", 10);
    expect(calls(items([leave]))[0]).toMatchObject({ state: "loading" });
    expect(calls(items([join, leave]))[0]).toMatchObject({ state: "finished" });
  });

  it("follow the timestamps, not the timeline order", () => {
    const join = member("a", "join", 0);
    const leave = member("a", "leave", 10);
    const list = items([leave, join]);
    expect(calls(list)[0]).toMatchObject({ state: "finished", duration_ms: 10 * 60_000 });
  });

  it("are per slot", () => {
    const list = items([member("a", "join", 0), member("b", "join", 1, { ...bob, slot: "m.call#OTHER" }), member("a", "leave", 2), member("b", "leave", 3, { ...bob, slot: "m.call#OTHER" })]);
    expect(kinds(list)).toEqual(["call_started", "call_started", "call", "call"]);
    expect(calls(list).map((c) => c.kind === "call" && c.slot_id)).toEqual([SLOT, "m.call#OTHER"]);
  });

  it("leave a second leave of a member as a raw item", () => {
    const list = items([member("a", "join", 0), member("a", "leave", 5), member("a", "leave", 6)]);
    expect(kinds(list)).toEqual(["call_started", "call", "raw"]);
  });

  it("read the stable type, msc4354_sticky_key and a leave with nothing but the sticky key", () => {
    const join = event({ type: "m.rtc.member", origin_server_ts: at(27, 0), content: { member: { id: "x", membership: "join" }, msc4354_sticky_key: "x" } });
    const leave = event({ type: "m.rtc.member", origin_server_ts: at(27, 3), content: { msc4354_sticky_key: "x" } });
    expect(calls(items([join, leave]))[0]).toMatchObject({ state: "finished", slot_id: "", duration_ms: 3 * 60_000 });
  });

  it("count a member event without `membership` as a join", () => {
    const join = event({ type: "org.matrix.msc4143.rtc.member", origin_server_ts: at(27, 0), content: { slot_id: SLOT, member: { id: "x" }, application: { type: "m.call" }, msc4354_sticky_key: "x" } });
    const leave = event({ type: "org.matrix.msc4143.rtc.member", origin_server_ts: at(27, 2), content: { msc4354_sticky_key: "x" } });
    expect(calls(items([join]))[0]).toMatchObject({ state: "ongoing" });
    expect(calls(items([join, leave]))[0]).toMatchObject({ state: "finished" });
  });

  describe("members are told apart by sender, event type and member id (MSC4354 ephemeral map)", () => {
    it("two users with the same member id: the leave of one does not end the call", () => {
      const join = [member("m", "join", 0), member("m", "join", 1, bob)];
      expect(calls(items([...join, member("m", "leave", 2)]))[0]).toMatchObject({ state: "ongoing" });
      expect(calls(items([...join, member("m", "leave", 2), member("m", "leave", 3, bob)]))[0]).toMatchObject({ state: "finished", ended_at: at(27, 3) });
    });

    it("a leave sent by someone else for a member id does not end that membership: it is that sender's loose end", () => {
      const list = items([member("a", "join", 0), member("a", "leave", 1, bob)]);
      expect(kinds(list)).toEqual(["call_started", "call"]);
      // alice is still joined; bob's leave has no loaded join, so the call's start may be older
      expect(calls(list)[0]).toMatchObject({ state: "loading", ended_at: undefined });
    });

    it("the stable and the unstable event type with the same member id are separate members", () => {
      const stableJoin = event({ type: "m.rtc.member", origin_server_ts: at(27, 1), content: { slot_id: SLOT, member: { id: "a", membership: "join" }, sticky_key: "a" } });
      const list = items([member("a", "join", 0), stableJoin, member("a", "leave", 2)]);
      expect(calls(list)).toHaveLength(1);
      expect(calls(list)[0]).toMatchObject({ state: "ongoing" });
    });
  });

  describe("members coming and going", () => {
    it("stays one call while someone is always joined", () => {
      const events = [
        member("a1", "join", 0),
        member("b1", "join", 1, bob),
        member("a1", "leave", 2),
        member("a2", "join", 3), // alice rejoins with a new member id
        member("b1", "leave", 4, bob),
      ];
      expect(calls(items(events))).toHaveLength(1);
      expect(calls(items(events))[0]).toMatchObject({ state: "ongoing" });
      expect(calls(items([...events, member("a2", "leave", 5)]))[0]).toMatchObject({ state: "finished", started_at: at(27, 0), ended_at: at(27, 5) });
    });

    it("stays joined across a refresh of the membership (a new join with the same member id)", () => {
      const list = items([member("a", "join", 0), member("a", "join", 1), member("b", "join", 2, bob), member("b", "leave", 3, bob)]);
      expect(calls(list)).toHaveLength(1);
      expect(calls(list)[0]).toMatchObject({ state: "ongoing" });
    });

    it("counts a member once however often they refresh", () => {
      const list = items([member("a", "join", 0), member("a", "join", 1), member("a", "join", 2), member("a", "leave", 3)]);
      expect(calls(list)[0]).toMatchObject({ state: "finished", participants: ["@alice:example.org"] });
    });

    it("hands over at the same instant: a join and a leave with the same timestamp keep one call", () => {
      const list = items([member("a", "join", 0), member("b", "join", 5, bob), member("a", "leave", 5), member("b", "leave", 9, bob)]);
      expect(calls(list)).toHaveLength(1);
      expect(calls(list)[0]).toMatchObject({ state: "finished", duration_ms: 9 * 60_000 });
    });

    it("ends the call only with the last leave, whichever order the members leave in", () => {
      const joins = [member("a", "join", 0), member("b", "join", 1, bob), member("c", "join", 2, { sender: "@carol:example.org" })];
      for (const order of [["a", "b", "c"], ["c", "b", "a"], ["b", "a", "c"]]) {
        const senders: Record<string, string> = { a: "@alice:example.org", b: "@bob:example.org", c: "@carol:example.org" };
        const leaves = order.map((id, i) => member(id, "leave", 10 + i, { sender: senders[id] }));
        expect(calls(items([...joins, ...leaves.slice(0, 2)]))[0]).toMatchObject({ state: "ongoing" });
        expect(calls(items([...joins, ...leaves]))[0]).toMatchObject({ state: "finished", ended_at: at(27, 12) });
      }
    });
  });

  describe("a member counts with one join/leave pair; its other events are ignored (raw)", () => {
    const summary = (list: TimelineItem[]) => list.map((i) => (i.kind === "call" ? `call:${i.state}` : i.kind));

    it("leaving twice: one finished call, the second leave is ignored", () => {
      const list = items([member("a", "join", 0), member("a", "leave", 1), member("a", "leave", 2)]);
      expect(summary(list)).toEqual(["call_started", "call:finished", "raw"]);
      expect(list[1].raw_events).toHaveLength(2);
    });

    it("leaving twice, the second leave older than the join (it arrived late): no loading call", () => {
      const late = member("a", "leave", 0);
      const list = items([member("a", "join", 1), member("a", "leave", 2), late]);
      expect(summary(list)).toEqual(["call_started", "call:finished", "raw"]);
      expect(list[2].raw_events).toEqual([late]);
    });

    it("a stale leave before the join is ignored", () => {
      const list = items([member("a", "leave", 0), member("a", "join", 1), member("a", "leave", 2)]);
      expect(summary(list)).toEqual(["raw", "call_started", "call:finished"]);
    });

    it("leaving twice while others stay: the call goes on, and is finished by the others' leaves", () => {
      const events = [member("b", "join", 0, bob), member("a", "join", 1), member("a", "leave", 2), member("a", "leave", 3)];
      expect(calls(items(events))[0]).toMatchObject({ state: "ongoing" });
      expect(calls(items([...events, member("b", "leave", 4, bob)]))[0]).toMatchObject({ state: "finished", ended_at: at(27, 4) });
    });

    it("a join after the pair (a reused member id) is ignored", () => {
      const list = items([member("a", "join", 0), member("a", "leave", 1), member("a", "join", 2), member("a", "leave", 3)]);
      expect(summary(list)).toEqual(["call_started", "call:finished", "raw", "raw"]);
    });

    it("updates between the join and the leave stay part of the call", () => {
      const events = [member("a", "join", 0), member("a", "join", 1), member("a", "leave", 2)];
      const list = items(events);
      expect(summary(list)).toEqual(["call_started", "call:finished"]);
      expect(ids(list[1])).toEqual(events.map((e) => e.event_id));
    });

    it("without a loaded join, the first leave is a loose end (loading) and further leaves are ignored", () => {
      const list = items([member("a", "leave", 0), member("a", "leave", 1)]);
      expect(summary(list)).toEqual(["call_started", "call:loading", "raw"]);
    });
  });

  describe("user and device counts", () => {
    const carol = { sender: "@carol:example.org" };
    const counts = (list: MatrixEvent[]) => {
      const { active_users, active_devices, total_users, total_devices } = calls(items(list))[0] as CallItem;
      return { active_users, active_devices, total_users, total_devices };
    };

    it("count who is joined now and who the call had; nobody is active once it ended", () => {
      const joins = [member("a", "join", 0), member("b", "join", 1, bob), member("c", "join", 2, carol)];
      expect(counts(joins.slice(0, 1))).toEqual({ active_users: 1, active_devices: 1, total_users: 1, total_devices: 1 });
      expect(counts(joins)).toEqual({ active_users: 3, active_devices: 3, total_users: 3, total_devices: 3 });
      expect(counts([...joins, member("b", "leave", 3, bob)])).toEqual({ active_users: 2, active_devices: 2, total_users: 3, total_devices: 3 });
      expect(counts([...joins, member("b", "leave", 3, bob), member("a", "leave", 4), member("c", "leave", 5, carol)])).toEqual({ active_users: 0, active_devices: 0, total_users: 3, total_devices: 3 });
    });

    it("list the active users while the call goes on, and keep everyone in participants", () => {
      const joins = [member("a", "join", 0), member("b", "join", 1, bob), member("c", "join", 2, carol)];
      expect(calls(items([...joins, member("a", "leave", 3)]))[0]).toMatchObject({
        active_participants: ["@bob:example.org", "@carol:example.org"],
        participants: ["@alice:example.org", "@bob:example.org", "@carol:example.org"],
      });
      const ended = [...joins, member("a", "leave", 3), member("b", "leave", 4, bob), member("c", "leave", 5, carol)];
      expect(calls(items(ended))[0]).toMatchObject({ active_participants: [], participants: ["@alice:example.org", "@bob:example.org", "@carol:example.org"] });
    });

    it("keep a user active while one of their devices is joined", () => {
      const events = [member("phone", "join", 0), member("laptop", "join", 1), member("phone", "leave", 2)];
      expect(calls(items(events))[0]).toMatchObject({ active_participants: ["@alice:example.org"] });
    });

    it("count a user on two devices once as a user and twice as a device", () => {
      const events = [member("phone", "join", 0), member("laptop", "join", 1)];
      expect(counts(events)).toEqual({ active_users: 1, active_devices: 2, total_users: 1, total_devices: 2 });
      expect(counts([...events, member("phone", "leave", 2)])).toEqual({ active_users: 1, active_devices: 1, total_users: 1, total_devices: 2 });
    });

    it("count a refresh once and ignore a second leave", () => {
      const list = [member("a", "join", 0), member("a", "join", 1), member("b", "join", 2, bob), member("b", "leave", 3, bob), member("b", "leave", 4, bob)];
      expect(counts(list)).toEqual({ active_users: 1, active_devices: 1, total_users: 2, total_devices: 2 });
    });

    it("count a member with a loose leave as active until that leave", () => {
      const loose = [member("b", "join", 1, bob), member("a", "leave", 2)];
      expect(counts(loose)).toEqual({ active_users: 1, active_devices: 1, total_users: 2, total_devices: 2 });
    });

    /** A join or leave that names its device (`member.device_id`), as older drafts and matrix-js-sdk do. */
    const onDevice = (id: string, membership: "join" | "leave", minute: number, device: string, fields: Partial<MatrixEvent> = {}) =>
      event({ type: "org.matrix.msc4143.rtc.member", origin_server_ts: at(27, minute), ...fields, content: { slot_id: SLOT, member: { id, membership, device_id: device }, sticky_key: id } });

    it("count a device that rejoins with a new member id once when the events name the device", () => {
      const events = [onDevice("m1", "join", 0, "PHONE"), onDevice("m2", "join", 1, "LAPTOP"), onDevice("m1", "leave", 2, "PHONE"), onDevice("m3", "join", 3, "PHONE")];
      expect(counts(events)).toEqual({ active_users: 1, active_devices: 2, total_users: 1, total_devices: 2 });
    });

    it("count one membership as one device when the events do not name it", () => {
      const events = [member("m1", "join", 0), member("m2", "join", 1), member("m1", "leave", 2), member("m3", "join", 3)];
      expect(counts(events)).toEqual({ active_users: 1, active_devices: 2, total_users: 1, total_devices: 3 });
    });

    it("tell devices with the same id of different users apart", () => {
      expect(counts([onDevice("a", "join", 0, "DEV"), onDevice("b", "join", 1, "DEV", bob)])).toMatchObject({ active_devices: 2, total_devices: 2 });
    });

    it("keep the device of a membership when only its join names it", () => {
      const events = [onDevice("m1", "join", 0, "PHONE"), onDevice("m2", "join", 1, "PHONE"), member("m1", "leave", 2)];
      // m1 and m2 are the same device; the leave of m1 (no device id) still belongs to PHONE
      expect(counts(events)).toEqual({ active_users: 1, active_devices: 1, total_users: 1, total_devices: 1 });
    });
  });

  describe("occupancy: users joined over time", () => {
    const occupancy = (list: MatrixEvent[]) => calls(items(list)).map((c) => (c as CallItem).occupancy.map(({ t, users }) => [(t - at(27)) / 60_000, users]));

    it("step at every join and leave, ending with 0 when the call ended", () => {
      expect(occupancy([member("a", "join", 0), member("b", "join", 5, bob), member("a", "leave", 10), member("b", "leave", 20, bob)])).toEqual([
        [
          [0, 1],
          [5, 2],
          [10, 1],
          [20, 0],
        ],
      ]);
    });

    it("end with the last change while the call is ongoing", () => {
      expect(occupancy([member("a", "join", 0), member("b", "join", 5, bob), member("a", "leave", 10)])).toEqual([
        [
          [0, 1],
          [5, 2],
          [10, 1],
        ],
      ]);
    });

    it("start with the users joined before the oldest loaded event when loading", () => {
      expect(occupancy([member("b", "join", 5, bob), member("a", "leave", 10), member("b", "leave", 20, bob)])).toEqual([
        [
          [5, 2],
          [10, 1],
          [20, 0],
        ],
      ]);
    });

    it("count users, not devices", () => {
      expect(occupancy([member("phone", "join", 0), member("laptop", "join", 1), member("phone", "leave", 2), member("laptop", "leave", 3)])).toEqual([
        [
          [0, 1],
          [3, 0],
        ],
      ]);
    });

    it("collapse a join and a leave at the same time", () => {
      expect(occupancy([member("a", "join", 0), member("b", "join", 5, bob), member("b", "leave", 5, bob), member("a", "leave", 10)])).toEqual([
        [
          [0, 1],
          [10, 0],
        ],
      ]);
    });

    it("are per call", () => {
      expect(occupancy([member("a", "join", 0), member("a", "leave", 5), member("b", "join", 10, bob), member("b", "leave", 15, bob)])).toEqual([
        [
          [0, 1],
          [5, 0],
        ],
        [
          [10, 1],
          [15, 0],
        ],
      ]);
    });
  });

  it("get a date separator for a call that ends on the next day", () => {
    const list = buildTimeline([member("a", "join", 0), member("a", "leave", 0, { origin_server_ts: at(28) })]).timelineItems;
    expect(kinds(list)).toEqual(["date", "call_started", "date", "call"]);
  });
});

describe("media", () => {
  const image = { msgtype: "m.image", body: "photo.jpg", url: "mxc://example.org/photo", info: { mimetype: "image/jpeg", size: 31037, w: 394, h: 398, thumbnail_url: "mxc://example.org/thumb" } };

  it("an image message is a media item with its file", () => {
    const e = event({ content: image });
    expect(items([e])).toEqual([
      {
        kind: "media",
        key: e.event_id,
        raw_events: [e],
        event_id: e.event_id,
        sender: "@alice:example.org",
        timestamp: e.origin_server_ts,
        msgtype: "m.image",
        message_body: "photo.jpg",
        edited: false,
        media: {
          mediatype: "m.image",
          url: "mxc://example.org/photo",
          encrypted: false,
          filename: "photo.jpg",
          caption: undefined,
          mimetype: "image/jpeg",
          size: 31037,
          width: 394,
          height: 398,
          duration_ms: undefined,
          thumbnail_url: "mxc://example.org/thumb",
        },
      },
    ]);
  });

  it("reads a caption: body differs from filename (spec v1.10 media captions)", () => {
    expect(items([event({ content: { ...image, filename: "photo.jpg", body: "Sunset at the lake" } })])[0]).toMatchObject({ media: { filename: "photo.jpg", caption: "Sunset at the lake" } });
    expect(items([event({ content: { ...image, filename: "photo.jpg", body: "photo.jpg" } })])[0]).toMatchObject({ media: { filename: "photo.jpg", caption: undefined } });
  });

  it("takes the url of an encrypted file", () => {
    const content = { msgtype: "m.file", body: "notes.pdf", file: { url: "mxc://example.org/enc", key: {}, iv: "", hashes: {}, v: "v2" }, info: { mimetype: "application/pdf", size: 2_000_000 } };
    expect(items([event({ content })])[0]).toMatchObject({ kind: "media", media: { mediatype: "m.file", url: "mxc://example.org/enc", encrypted: true, size: 2_000_000 } });
  });

  it("reads the duration of audio and video", () => {
    expect(items([event({ content: { msgtype: "m.video", body: "clip.mp4", url: "mxc://e/v", info: { duration: 65_000, w: 1280, h: 720 } } })])[0]).toMatchObject({ kind: "media", media: { mediatype: "m.video", duration_ms: 65_000 } });
    expect(items([event({ content: { msgtype: "m.audio", body: "voice.ogg", url: "mxc://e/a", info: { duration: 4_000 } } })])[0]).toMatchObject({ kind: "media", media: { mediatype: "m.audio", duration_ms: 4_000 } });
  });

  it("applies an edit: a new caption", () => {
    const original = event({ content: { ...image, filename: "photo.jpg", body: "Sunset" } });
    const e = event({ content: { msgtype: "m.image", body: "* Sunset!", "m.new_content": { ...image, filename: "photo.jpg", body: "Sunset at the lake" }, "m.relates_to": { rel_type: "m.replace", event_id: original.event_id } } });
    const [item] = items([original, e]);
    expect(item).toMatchObject({ kind: "media", edited: true, media: { caption: "Sunset at the lake" } });
    expect(ids(item)).toEqual([original.event_id, e.event_id]);
  });

  it("a thread root with an image is a thread_start; a media reply is the tail's latest reply", () => {
    const root = event({ content: image });
    const list = items([root, event({ content: { ...image, body: "another.jpg", "m.relates_to": { rel_type: "m.thread", event_id: root.event_id } } })]);
    expect(kinds(list)).toEqual(["thread_start", "thread_tail"]);
    expect(list[1]).toMatchObject({ latest_reply: { msgtype: "m.image", message_body: "another.jpg" } });
  });
});

describe("gallery (MSC4274)", () => {
  const itemtypes = [
    { itemtype: "m.image", body: "a.jpg", url: "mxc://e/a", info: { w: 10, h: 20 } },
    { itemtype: "m.video", body: "b.mp4", url: "mxc://e/b", info: { duration: 3000 } },
    { itemtype: "m.file", filename: "c.pdf", body: "the slides", url: "mxc://e/c" },
  ];

  it("is a gallery item with its caption and items in order", () => {
    const e = event({ content: { msgtype: "m.gallery", body: "FOSDEM photos", itemtypes } });
    const [item] = items([e]);
    expect(item).toMatchObject({ kind: "gallery", caption: "FOSDEM photos", raw_events: [e] });
    expect(item.kind === "gallery" && item.items.map((m) => [m.mediatype, m.filename, m.caption])).toEqual([
      ["m.image", "a.jpg", undefined],
      ["m.video", "b.mp4", undefined],
      ["m.file", "c.pdf", "the slides"],
    ]);
  });

  it("reads the unstable msgtype dm.filament.gallery", () => {
    expect(items([event({ content: { msgtype: "dm.filament.gallery", body: "", itemtypes } })])[0]).toMatchObject({ kind: "gallery", caption: "" });
  });

  it("leaves out items without itemtype or body", () => {
    const [item] = items([event({ content: { msgtype: "m.gallery", body: "", itemtypes: [{ body: "no type" }, { itemtype: "m.image" }, "junk", itemtypes[0]] } })]);
    expect(item.kind === "gallery" && item.items).toHaveLength(1);
  });

  it("is a plain message when itemtypes is missing", () => {
    expect(kinds(items([event({ content: { msgtype: "m.gallery", body: "no items" } })]))).toEqual(["message"]);
  });

  it("applies an edit of the caption", () => {
    const original = event({ content: { msgtype: "m.gallery", body: "photos", itemtypes } });
    const e = event({ content: { msgtype: "m.gallery", body: "* FOSDEM photos", "m.new_content": { msgtype: "m.gallery", body: "FOSDEM photos", itemtypes }, "m.relates_to": { rel_type: "m.replace", event_id: original.event_id } } });
    expect(items([original, e])[0]).toMatchObject({ kind: "gallery", caption: "FOSDEM photos", edited: true });
  });
});

describe("sticker", () => {
  it("is a sticker item with its description and image", () => {
    const e = event({ type: "m.sticker", content: { body: "Party parrot", url: "mxc://e/parrot", info: { w: 128, h: 128, mimetype: "image/png" } } });
    expect(items([e])[0]).toMatchObject({ kind: "sticker", body: "Party parrot", raw_events: [e], media: { url: "mxc://e/parrot", width: 128, height: 128 } });
  });

  it("is raw without a url", () => {
    expect(kinds(items([event({ type: "m.sticker", content: { body: "no image" } })]))).toEqual(["raw"]);
  });
});

describe("media in threads", () => {
  const image = { msgtype: "m.image", body: "photo.jpg", url: "mxc://example.org/photo", info: { w: 400, h: 300 } };
  const thread = (root: MatrixEvent) => ({ "m.relates_to": { rel_type: "m.thread", event_id: root.event_id } });
  const tailOf = (list: TimelineItem[]) => {
    const tail = list.find((i) => i.kind === "thread_tail");
    if (tail?.kind !== "thread_tail") throw new Error("no thread_tail");
    return tail;
  };

  it("give a media root its media, on thread_start and as the tail's root", () => {
    const root = event({ content: { ...image, filename: "photo.jpg", body: "Sunset" } });
    const list = items([root, reply(root, "nice")]);
    expect(list[0]).toMatchObject({ kind: "thread_start", msgtype: "m.image", gallery: undefined, media: { url: "mxc://example.org/photo", filename: "photo.jpg", caption: "Sunset", width: 400 } });
    expect(tailOf(list).root.media).toMatchObject({ caption: "Sunset" });
  });

  it("give media replies their media, in replies and as latest_reply", () => {
    const root = message("root");
    const file = event({ content: { msgtype: "m.file", body: "notes.pdf", url: "mxc://e/notes", ...thread(root) } });
    const photo = event({ content: { ...image, ...thread(root) } });
    const tail = tailOf(items([root, file, photo]));
    expect(tail.replies.map((r) => [r.msgtype, r.media?.url])).toEqual([
      ["m.file", "mxc://e/notes"],
      ["m.image", "mxc://example.org/photo"],
    ]);
    expect(tail.latest_reply).toMatchObject({ event_id: photo.event_id, media: { mediatype: "m.image", filename: "photo.jpg" } });
  });

  it("give a gallery reply its items as gallery, the caption as message_body", () => {
    const root = message("root");
    const itemtypes = [
      { itemtype: "m.image", body: "a.jpg", url: "mxc://e/a" },
      { itemtype: "m.video", body: "b.mp4", url: "mxc://e/b" },
    ];
    const tail = tailOf(items([root, event({ content: { msgtype: "m.gallery", body: "trip", itemtypes, ...thread(root) } })]));
    expect(tail.latest_reply).toMatchObject({ msgtype: "m.gallery", message_body: "trip", media: undefined });
    expect(tail.latest_reply?.gallery?.map((m) => [m.mediatype, m.url])).toEqual([
      ["m.image", "mxc://e/a"],
      ["m.video", "mxc://e/b"],
    ]);
  });

  it("apply an edit of a media reply's caption", () => {
    const root = message("root");
    const photo = event({ content: { ...image, filename: "photo.jpg", body: "Sunset", ...thread(root) } });
    const fix = event({ content: { msgtype: "m.image", body: "* Sunset!", "m.new_content": { ...image, filename: "photo.jpg", body: "Sunset at the lake" }, "m.relates_to": { rel_type: "m.replace", event_id: photo.event_id } } });
    const tail = tailOf(items([root, photo, fix]));
    expect(tail.replies[0]).toMatchObject({ edited: true, message_body: "Sunset at the lake", media: { caption: "Sunset at the lake", url: "mxc://example.org/photo" } });
    expect(tail.raw_events.map((e) => e.event_id)).toEqual([photo.event_id, fix.event_id]);
  });

  it("count a sticker reply and list it with its image (msgtype m.sticker)", () => {
    const root = message("root");
    const parrot = event({ type: "m.sticker", content: { body: "Party parrot", url: "mxc://e/parrot", info: { w: 128, h: 128 }, ...thread(root) } });
    const list = items([root, reply(root, "hi"), parrot]);
    expect(kinds(list)).toEqual(["thread_start", "thread_tail"]);
    const tail = tailOf(list);
    expect(tail.reply_count).toBe(2);
    expect(tail.replies).toHaveLength(2);
    expect(tail.latest_reply).toMatchObject({ event_id: parrot.event_id, msgtype: "m.sticker", message_body: "Party parrot", edited: false, gallery: undefined, media: { url: "mxc://e/parrot", width: 128 } });
  });

  it("make a sticker with replies a thread_start with its image", () => {
    const parrot = event({ type: "m.sticker", content: { body: "Party parrot", url: "mxc://e/parrot" } });
    expect(items([parrot, reply(parrot, "ha")])[0]).toMatchObject({ kind: "thread_start", msgtype: "m.sticker", media: { url: "mxc://e/parrot" }, reply_count: 1 });
  });

  it("give text messages no media", () => {
    const root = message("root");
    const tail = tailOf(items([root, reply(root, "text")]));
    expect(tail.root).toMatchObject({ media: undefined, gallery: undefined });
    expect(tail.latest_reply).toMatchObject({ media: undefined, gallery: undefined });
  });
});

describe("eventIdOf", () => {
  it("names the event an item stands for", () => {
    const root = message("root");
    const r1 = reply(root, "first");
    const r2 = reply(root, "second", { origin_server_ts: at(27, 5) });
    const plain = message("plain", { origin_server_ts: at(27, 6) });
    const join = event({ type: "org.matrix.msc4143.rtc.member", origin_server_ts: at(27, 7), content: { slot_id: "m.call#ROOM", member: { id: "a", membership: "join" }, sticky_key: "a", application: { type: "m.call" } } });
    const leave = event({ type: "org.matrix.msc4143.rtc.member", origin_server_ts: at(27, 8), content: { slot_id: "m.call#ROOM", member: { id: "a", membership: "leave" }, sticky_key: "a" } });
    const all = buildTimeline([root, r1, r2, plain, join, leave]).timelineItems;
    expect(all.map((i) => [i.kind, eventIdOf(i)])).toEqual([
      ["date", undefined],
      ["thread_start", root.event_id],
      ["thread_tail", r2.event_id],
      ["message", plain.event_id],
      ["call_started", join.event_id],
      ["call", leave.event_id],
    ]);
  });
});

describe("legacy call members (org.matrix.msc3401.call.member state events)", () => {
  const ALICE = "@alice:example.org";
  const BOB = "@bob:example.org";
  /** The content Element Call sends for a device, as in the room this was reported from. */
  const joinContent = (device: string, user = ALICE) => ({
    application: "m.call",
    call_id: "",
    device_id: device,
    expires: 14400000,
    foci_preferred: [{ livekit_alias: "!room:example.org", livekit_service_url: "https://livekit-jwt.example.org", type: "livekit" }],
    focus_active: { focus_selection: "multi_sfu", type: "livekit" },
    "m.call.intent": "video",
    membershipID: `${user}:${device}`,
    scope: "m.room",
  });
  const legacy = (device: string, joined: boolean, minute: number, user = ALICE, content?: Record<string, unknown>) =>
    event({ type: "org.matrix.msc3401.call.member", sender: user, state_key: `_${user}_${device}`, origin_server_ts: at(27, minute), content: joined ? (content ?? joinContent(device, user)) : {} });
  const calls = (list: TimelineItem[]) => list.filter((i): i is CallItem => i.kind === "call");
  const summary = (list: TimelineItem[]) => list.map((i) => (i.kind === "call" ? `call:${i.state}` : i.kind));

  it("a join and its leave (empty content) make a finished call, like MSC4143 members", () => {
    const events = [legacy("PHONE", true, 0), legacy("LAPTOP", true, 2, BOB), legacy("PHONE", false, 5), legacy("LAPTOP", false, 9, BOB)];
    const list = items(events);
    expect(summary(list)).toEqual(["call_started", "call:finished"]);
    expect(list[0]).toMatchObject({ slot_id: "m.call#ROOM", application: "m.call", sender: ALICE });
    expect(calls(list)[0]).toMatchObject({ duration_ms: 9 * 60_000, participants: [ALICE, BOB], total_users: 2, total_devices: 2 });
    expect(ids(list[1])).toEqual(events.map((e) => e.event_id));
  });

  it("is ongoing while a device's state has its join", () => {
    expect(calls(items([legacy("PHONE", true, 0), legacy("LAPTOP", true, 1, BOB), legacy("PHONE", false, 2)]))[0]).toMatchObject({ state: "ongoing", active_participants: [BOB], active_devices: 1 });
  });

  it("a device that joins again with the same state key starts a new membership (two calls)", () => {
    const list = items([legacy("PHONE", true, 0), legacy("PHONE", false, 5), legacy("PHONE", true, 10), legacy("PHONE", false, 15)]);
    expect(summary(list)).toEqual(["call_started", "call:finished", "call_started", "call:finished"]);
  });

  it("a rejoin while others stay is one call; the device counts once (its device_id)", () => {
    const list = items([legacy("PHONE", true, 0), legacy("LAPTOP", true, 1, BOB), legacy("PHONE", false, 2), legacy("PHONE", true, 3), legacy("PHONE", false, 4), legacy("LAPTOP", false, 5, BOB)]);
    expect(summary(list)).toEqual(["call_started", "call:finished"]);
    expect(calls(list)[0]).toMatchObject({ total_users: 2, total_devices: 2 });
  });

  it("a refresh (the join sent again) keeps the membership", () => {
    const list = items([legacy("PHONE", true, 0), legacy("PHONE", true, 30), legacy("PHONE", false, 40)]);
    expect(summary(list)).toEqual(["call_started", "call:finished"]);
    expect(calls(list)[0]).toMatchObject({ duration_ms: 40 * 60_000 });
  });

  it("a second empty content is ignored (raw)", () => {
    expect(summary(items([legacy("PHONE", true, 0), legacy("PHONE", false, 5), legacy("PHONE", false, 6)]))).toEqual(["call_started", "call:finished", "raw"]);
  });

  it("a leave without a loaded join is a loose end (loading)", () => {
    expect(calls(items([legacy("PHONE", false, 5)]))[0]).toMatchObject({ state: "loading" });
  });

  it("meets MSC4143 members of a room call in the same call", () => {
    const rtc = (id: string, membership: "join" | "leave", minute: number) =>
      event({ type: "org.matrix.msc4143.rtc.member", sender: BOB, origin_server_ts: at(27, minute), content: { slot_id: "m.call#ROOM", member: { id, membership }, application: { type: "m.call" }, sticky_key: id } });
    const list = items([legacy("PHONE", true, 0), rtc("b", "join", 1), legacy("PHONE", false, 2), rtc("b", "leave", 3)]);
    expect(summary(list)).toEqual(["call_started", "call:finished"]);
    expect(calls(list)[0]).toMatchObject({ participants: [ALICE, BOB], duration_ms: 3 * 60_000 });
  });

  it("a call_id names a slot of its own", () => {
    const list = items([legacy("PHONE", true, 0, ALICE, { ...joinContent("PHONE"), call_id: "standup" }), legacy("LAPTOP", true, 1, BOB)]);
    expect(list.filter((i) => i.kind === "call_started").map((i) => i.kind === "call_started" && i.slot_id)).toEqual(["m.call#standup", "m.call#ROOM"]);
  });

  it("the older form with every device of a user in one event (memberships) stays raw", () => {
    const e = event({ type: "org.matrix.msc3401.call.member", state_key: ALICE, content: { memberships: [{ device_id: "PHONE", call_id: "", application: "m.call" }] } });
    expect(kinds(items([e]))).toEqual(["raw"]);
  });
});
