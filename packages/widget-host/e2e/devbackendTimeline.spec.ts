/** DevBackendView › the Timeline panel of the room dev tools: the predefined forms, the raw JSON form, delayed events and a widget's pagination request. Every sent event reaches the store and a running widget. */
import { expect, type Host, LAB, NEW, NEW_WIDGET, roomToolsToggle, test } from "./host";

type TimelineEvent = { eventType: string; sender: string; content: Record<string, unknown> };
const last = async (host: Host) => ((await host.store(LAB)).timeline as TimelineEvent[]).at(-1)!;
const forwards = async (host: Host) => (await host.actions(NEW, "toWidget")).filter((a) => a.endsWith("forward_event")).length;

const toggle = (host: Host, panel: "State" | "Timeline") => roomToolsToggle(host.devBackendView, panel);
/** Chooses a form in the menu of "Send event". */
const eventForm = async (host: Host, name: "Message" | "Sticker" | "RTC member" | "Image / audio" | "Raw JSON") => {
  await host.devBackendView.getByRole("button", { name: /^Send event form, / }).click();
  await host.page.getByRole("menu", { name: "Send event form" }).getByRole("menuitemradio", { name, exact: true }).click();
};

test.beforeEach(async ({ host }) => {
  await host.populate("lab", { behavior: { autoApproveCapabilities: true }, open: [{ room: LAB, widgets: [NEW_WIDGET] }] });
  await host.ready(NEW);
  // Only the Timeline panel, as the stories draw it. The drafts are state of the panel, which outlives `populate`: closing and opening the panel resets them.
  await toggle(host, "State").click();
  await toggle(host, "Timeline").click();
  await toggle(host, "Timeline").click();
  await host.devBackendView.getByRole("button", { name: "Send event", exact: true }).click();
});

/** The widget only asks to be told about messages and reactions: ask for another event type too. */
async function follow(host: Host, type: string) {
  const before = (await host.actions(NEW, "toWidget")).length;
  await host.frame(NEW).locator("#caps").fill(`host:org.matrix.mscXXXX.forward_event.timeline:${type}`);
  await host.frame(NEW).getByRole("button", { name: "request_capabilities" }).click();
  await expect(host.frame(NEW).locator("#state")).toContainText(`forward_event.timeline:${type}`);
  return before;
}

test("message form: the event is added to the timeline and forwarded to the widget", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  const events = view.getByRole("list", { name: "Timeline events" }).getByRole("listitem");
  const count = await events.count();
  const forwarded = await forwards(host);

  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toHaveText("The body is missing.");
  await expect(events).toHaveCount(count);

  await form.getByLabel("Sender").fill("@bob:dev.local");
  await form.getByLabel("Body").fill("Hello from the DevBackendView");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(events).toHaveCount(count + 1);
  await expect(events.first()).toContainText("“Hello from the DevBackendView”");
  await expect(events.first()).toContainText("@bob:dev.local");
  expect(await last(host)).toMatchObject({ eventType: "m.room.message", sender: "@bob:dev.local", content: { msgtype: "m.text", body: "Hello from the DevBackendView" } });
  await expect.poll(() => forwards(host)).toBe(forwarded + 1);
  await expect(host.frame(NEW).locator("#log")).toContainText("Hello from the DevBackendView");
  await host.story("sidepanel-devbackendview--timeline");

  await events.first().getByRole("button", { name: /^m\.room\.message/ }).click();
  await expect(events.first().locator("pre.code")).toContainText("origin_server_ts");
});

test("thread: “Reply in thread” fills in the root, the message is sent into the thread; a reply's button continues its thread", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  const events = view.getByRole("list", { name: "Timeline events" }).getByRole("listitem");
  const thread = form.getByLabel("Thread", { exact: true });
  const send = async (body: string) => {
    await form.getByLabel("Body").fill(body);
    await form.getByRole("button", { name: "Send" }).click();
    await expect(events.first()).toContainText(`“${body}”`);
    return (await last(host)) as TimelineEvent & { eventId: string };
  };
  const relation = (root: string) => ({ rel_type: "m.thread", event_id: root, is_falling_back: true, "m.in_reply_to": { event_id: root } });

  const root = await send("The root");
  expect(root.content).not.toHaveProperty("m.relates_to");

  // From another form: the button switches to the message form and focuses the body.
  await eventForm(host, "Raw JSON");
  await events.first().getByRole("button", { name: "Reply in thread" }).click();
  await expect(thread).toHaveValue(root.eventId);
  await expect(form.getByLabel("Body")).toBeFocused();
  await host.story("sidepanel-devbackendview--timeline-thread");
  expect((await send("First reply")).content).toMatchObject({ body: "First reply", "m.relates_to": relation(root.eventId) });
  // Kept after sending.
  expect((await send("Second reply")).content).toMatchObject({ "m.relates_to": relation(root.eventId) });

  // A reply's button continues its thread, not a thread on the reply.
  await form.getByRole("button", { name: /^Clear thread/ }).click();
  await expect(thread).toHaveValue("");
  await events.first().getByRole("button", { name: "Reply in thread" }).click();
  await expect(thread).toHaveValue(root.eventId);

  // Empty: the main timeline; not an event ID: an error.
  await thread.fill("");
  expect((await send("Main timeline")).content).not.toHaveProperty("m.relates_to");
  await thread.fill("root");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toHaveText("The thread root must be an event ID ($…).");
});

test("sticker form: needs an mxc:// URI, then sends m.sticker", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  await follow(host, "m.sticker");
  const forwarded = await forwards(host);

  await eventForm(host, "Sticker");
  await form.getByLabel("Body").fill("Party parrot");
  await form.getByLabel("MXC URL").fill("https://example.org/parrot.png");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toContainText("mxc://");

  await form.getByLabel("MXC URL").fill("mxc://dev.local/parrot");
  await form.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => last(host)).toMatchObject({ eventType: "m.sticker", content: { body: "Party parrot", url: "mxc://dev.local/parrot" } });
  await expect.poll(() => forwards(host)).toBe(forwarded + 1);
});

test("RTC member form: a join adds a chip and renews the member ID; a chip and the switch send leaves", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  const memberId = form.getByRole("textbox", { name: "Member ID" });
  const chips = form.getByRole("group", { name: "Leave" }).getByRole("button");
  const join = (id: string) => ({ slot_id: "m.call#ROOM", member: { id, membership: "join" }, application: { type: "m.call" }, sticky_key: id });
  const leave = (id: string) => ({ slot_id: "m.call#ROOM", member: { id, membership: "leave" }, sticky_key: id });
  await follow(host, "org.matrix.msc4143.rtc.member");
  const forwarded = await forwards(host);

  // A random member ID, nothing joined yet.
  await eventForm(host, "RTC member");
  const first = await memberId.inputValue();
  expect(first).toMatch(/^DEV[A-HJ-NP-Z2-9]{5}$/);
  await expect(form.getByRole("group", { name: "Leave" })).toHaveCount(0);
  await host.story("sidepanel-devbackendview--timeline-rtc-member");
  await form.getByRole("button", { name: "New random member ID" }).click();
  await expect(memberId).not.toHaveValue(first);

  // Two devices of Alice, one of Bob: each join is a chip, the member ID a new one.
  const ids: string[] = [];
  for (const sender of ["@alice:dev.local", "@alice:dev.local", "@bob:dev.local"]) {
    await form.getByLabel("Sender").fill(sender);
    const id = await memberId.inputValue();
    ids.push(id);
    await form.getByRole("button", { name: "Join", exact: true }).click();
    await expect.poll(() => last(host)).toMatchObject({ eventType: "org.matrix.msc4143.rtc.member", sender, content: join(id) });
    await expect(memberId).not.toHaveValue(id);
  }
  await expect(chips).toHaveCount(3);
  await host.story("sidepanel-devbackendview--timeline-rtc-member-joined");

  // A chip sends its member's leave as its user (not the sender field's) and goes.
  await form.getByRole("button", { name: `Leave alice ${ids[0]}` }).click();
  await expect.poll(() => last(host)).toMatchObject({ sender: "@alice:dev.local", content: leave(ids[0]) });
  expect((await last(host)).content).toEqual(leave(ids[0]));
  await expect(chips).toHaveCount(2);

  // The switch: the leave of a typed member ID; one of a chip (same sender and member ID) removes the chip.
  await form.getByRole("switch", { name: "Joined" }).click();
  await memberId.fill("typed-1");
  await form.getByRole("button", { name: "Leave", exact: true }).click();
  await expect.poll(() => last(host)).toMatchObject({ sender: "@bob:dev.local", content: leave("typed-1") });
  await expect(chips).toHaveCount(2);
  await memberId.fill(ids[2]);
  await form.getByRole("button", { name: "Leave", exact: true }).click();
  await expect.poll(() => last(host)).toMatchObject({ sender: "@bob:dev.local", content: leave(ids[2]) });
  await expect(chips).toHaveCount(1);
  await expect.poll(() => forwards(host)).toBe(forwarded + 6);

  // Delayed (as the DevBackend's own user): a chip schedules its leave and stays.
  await form.getByRole("switch", { name: "Joined" }).click();
  await form.getByLabel("Sender").fill("@alice:dev.local");
  await form.getByRole("checkbox", { name: "Send delayed" }).check();
  await form.getByLabel("Delay in milliseconds").fill("60000");
  await expect(form.getByRole("button", { name: "Schedule join", exact: true })).toBeVisible();
  await host.story("sidepanel-devbackendview--timeline-rtc-member-delayed");
  await form.getByRole("button", { name: `Schedule leave alice ${ids[1]}` }).click();
  await expect.poll(async () => (await host.store(LAB)).delayed.length).toBe(1);
  await expect(chips).toHaveCount(1);
});

test("image / audio form: sends an m.room.message with the chosen message type", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  const forwarded = await forwards(host);

  await eventForm(host, "Image / audio");
  await form.getByLabel("Message type").selectOption("m.audio");
  await form.getByLabel("MXC URL").fill("mxc://dev.local/jingle");
  await form.getByLabel("Body").fill("jingle.ogg");
  await form.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => last(host)).toMatchObject({ eventType: "m.room.message", content: { msgtype: "m.audio", url: "mxc://dev.local/jingle", body: "jingle.ogg" } });
  await expect.poll(() => forwards(host)).toBe(forwarded + 1);
});

test("raw JSON form: invalid JSON shows an error and sends nothing, a valid event is sent", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  const editor = form.getByLabel("Event (JSON)");
  const count = (await host.store(LAB)).timeline.length;
  const forwarded = await forwards(host);

  await eventForm(host, "Raw JSON");
  await expect(editor).toHaveValue(/"m.room.message"/);
  await host.story("sidepanel-devbackendview--timeline-raw-json");

  await editor.fill('{ "type": "m.room.message", ');
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toContainText("Invalid JSON");
  await editor.fill('{ "type": "m.room.message" }');
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toHaveText('The event needs a "content" object.');
  expect((await host.store(LAB)).timeline).toHaveLength(count);

  await editor.fill('{ "type": "m.room.message", "sender": "@carol:dev.local", "content": { "msgtype": "m.emote", "body": "waves" } }');
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toHaveCount(0);
  await expect.poll(() => last(host)).toMatchObject({ eventType: "m.room.message", sender: "@carol:dev.local", content: { msgtype: "m.emote", body: "waves" } });
  await expect.poll(() => forwards(host)).toBe(forwarded + 1);
});

test("delayed event: it is listed under “Scheduled”; “Cancel” drops it and “Send now” sends it", async ({ host }) => {
  const view = host.devBackendView;
  const form = view.getByRole("form", { name: "Send event" });
  const scheduled = view.getByRole("list", { name: "Scheduled events" }).getByRole("listitem");
  const count = (await host.store(LAB)).timeline.length;
  const forwarded = await forwards(host);

  await form.getByLabel("Body").fill("See you later");
  await form.getByRole("checkbox", { name: "Send delayed" }).check();
  await form.getByLabel("Delay in milliseconds").fill("60000");
  await form.getByRole("button", { name: "Schedule" }).click();
  await form.getByLabel("Body").fill("Never sent");
  await form.getByRole("button", { name: "Schedule" }).click();
  await expect(scheduled).toHaveCount(2);
  await expect(scheduled.first()).toContainText("m.room.message");
  await expect(scheduled.first()).toContainText(/\d+\.\d s/);
  expect((await host.store(LAB)).delayed).toHaveLength(2);
  expect((await host.store(LAB)).timeline).toHaveLength(count);
  await host.story("sidepanel-devbackendview--timeline-delayed");

  await scheduled.last().getByRole("button", { name: "Cancel" }).click();
  await expect(scheduled).toHaveCount(1);
  await scheduled.first().getByRole("button", { name: "Restart" }).click();
  await expect(scheduled.first()).toContainText("1 restart");
  await scheduled.first().getByRole("button", { name: "Send now" }).click();
  await expect(scheduled).toHaveCount(0);
  const timeline = (await host.store(LAB)).timeline as TimelineEvent[];
  expect(timeline).toHaveLength(count + 1);
  expect(timeline.at(-1)).toMatchObject({ eventType: "m.room.message", content: { body: "See you later" } });
  await expect.poll(() => forwards(host)).toBe(forwarded + 1);
});

test("a delayed event of another sender is refused", async ({ host }) => {
  const form = host.devBackendView.getByRole("form", { name: "Send event" });
  await form.getByLabel("Sender").fill("@bob:dev.local");
  await form.getByLabel("Body").fill("Not mine");
  await form.getByRole("checkbox", { name: "Send delayed" }).check();
  await form.getByRole("button", { name: "Schedule" }).click();
  await expect(host.toast).toContainText("a delayed event is always sent by @alice:dev.local");
  expect((await host.store(LAB)).delayed).toHaveLength(0);
});

/** The result the test widget logged for its button `label` last: "<label> → <JSON>" (a string is logged as it is). */
async function logged<T>(host: Host, id: string, label: string): Promise<T> {
  const entry = host.frame(id).locator("#log pre", { hasText: `${label} →` }).first();
  const text = (await entry.textContent())!;
  const result = text.slice(text.indexOf("→") + 1).trim();
  try {
    return JSON.parse(result) as T;
  } catch {
    return result as T;
  }
}

test("a widget's pagination waits at the top of the events for “Resolve”: the generated messages reach the widget, then the start of the room", async ({ host }) => {
  type Read = { events: { event_id: string; type: string; content: { msgtype?: string } }[]; pagination: string };
  const view = host.devBackendView;
  const widget = host.frame(NEW);
  const log = widget.locator("#log");
  const request = view.getByRole("form", { name: "Pagination request" });
  const press = async (label: string) => {
    const count = await log.locator("pre", { hasText: `${label} →` }).count();
    await widget.getByRole("button", { name: label, exact: true }).click();
    await expect(log.locator("pre", { hasText: `${label} →` })).toHaveCount(count + 1);
  };

  // The widget reads what is cached: the three messages of the room, nothing older to read yet.
  await press("read_timeline (limit 10)");
  const newest = await logged<Read>(host, NEW, "read_timeline (limit 10)");
  expect(newest.events).toHaveLength(3);
  expect(newest.pagination).toBe("idle");
  await expect(request).toHaveCount(0);

  // It asks for more: the DevBackend shows the request and waits.
  await press("paginate_timeline (limit 5)");
  expect(await logged(host, NEW, "paginate_timeline (limit 5)")).toBe("paginating");
  await expect(request).toContainText("paginate_timeline");
  await expect(request).toContainText("5 requested");
  await expect(request.getByLabel("Messages to generate")).toHaveValue("5");
  await expect(log).toContainText('notify_timeline_update {"pagination":{"status":"paginating"}}');
  await host.story("sidepanel-devbackendview--timeline-pagination-requested");

  const stored = (await host.store(LAB)).timeline.length;
  await request.getByRole("button", { name: "Resolve" }).click();
  await expect(request).toHaveCount(0);
  await expect(log.locator("pre").first()).toContainText('notify_timeline_update {"pagination":{"status":"idle"}}');
  const timeline = (await host.store(LAB)).timeline as { eventId: string; eventType: string }[];
  expect(timeline).toHaveLength(stored + 5);
  const generated = timeline.slice(0, 5);
  expect(generated.every((e) => e.eventType === "m.room.message")).toBe(true);

  // Read again below the oldest event it had: the five new, older messages, newest first.
  await press("read_timeline older (limit 10)");
  const older = await logged<Read>(host, NEW, "read_timeline older (limit 10)");
  expect(older.events.map((e) => e.event_id)).toEqual(generated.map((e) => e.eventId).reverse());
  expect(older.events.every((e) => e.content.msgtype === "m.text")).toBe(true);
  expect(older.pagination).toBe("idle");

  // Once more, two messages and the start of the room.
  await press("paginate_timeline (limit 5)");
  await request.getByLabel("Messages to generate").fill("2");
  await request.getByRole("checkbox", { name: "Start reached" }).click();
  await request.getByRole("button", { name: "Resolve" }).click();
  await expect(log.locator("pre").first()).toContainText('notify_timeline_update {"pagination":{"status":"start_reached"}}');
  await press("read_timeline older (limit 10)");
  const start = await logged<Read>(host, NEW, "read_timeline older (limit 10)");
  expect(start.events).toHaveLength(2);
  expect(start.pagination).toBe("start_reached");
  await press("paginate_timeline (limit 5)");
  expect(await logged(host, NEW, "paginate_timeline (limit 5)")).toBe("start_reached");
  await expect(request).toHaveCount(0);
  expect(await host.actions(NEW, "fromWidget")).toEqual(expect.arrayContaining(["org.matrix.mscXXXX.read_timeline", "org.matrix.mscXXXX.paginate_timeline"]));
});
