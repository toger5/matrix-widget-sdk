import { expect, test } from "@playwright/test";

import { openWidget, send } from "./host";

const SLOT = "m.call#ROOM";
const member = (id: string, membership: "join" | "leave", sender = "@alice:example.org") => ({
  type: "org.matrix.msc4143.rtc.member",
  sender,
  content: { slot_id: SLOT, member: { id, membership }, sticky_key: id, ...(membership === "join" && { application: { type: "m.call" } }) },
});

test("RTC member events become a call that moves down and finishes", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  const kinds = () => widget.locator(".item").evaluateAll((items) => items.map((i) => i.getAttribute("data-kind")));
  const call = widget.locator('.item[data-kind="call"]');
  const people = () => call.locator(".participants [data-user-id]").evaluateAll((items) => items.map((i) => i.getAttribute("data-user-id")));

  await send(page, member("a", "join"));
  await expect.poll(kinds).toEqual(["date", "call_started", "call"]);
  await expect(widget.locator('.item[data-kind="call_started"]')).toContainText("m.call#ROOM");
  await expect(call.locator(".state")).toHaveText("Ongoing call");
  // the duration of an ongoing call counts up
  const before = await call.locator(".duration").textContent();
  await expect(call.locator(".duration")).not.toHaveText(before!, { timeout: 3_000 });

  await send(page, { type: "m.room.message", content: { msgtype: "m.text", body: "joining in a second" } });
  await send(page, member("b", "join", "@bob:example.org"));
  await expect.poll(kinds).toEqual(["date", "call_started", "message", "call"]);
  await expect.poll(people).toEqual(["@alice:example.org", "@bob:example.org"]);
  await expect(call.locator(".active")).toHaveText("2 in call");
  // nobody left yet: no "N joined"
  await expect(call.locator(".total")).toHaveCount(0);

  // wait until the call holds the leave ([3] events) before looking at its state
  await send(page, member("a", "leave"));
  await expect(call).toContainText("[3]");
  await expect(call.locator(".state")).toHaveText("Ongoing call");
  await expect(call.locator(".active")).toHaveText("1 in call");
  await expect(call.locator(".total")).toHaveText("2 joined");
  // ongoing: only who is in the call now
  await expect.poll(people).toEqual(["@bob:example.org"]);
  await send(page, member("b", "leave", "@bob:example.org"));
  await expect(call).toContainText("[4]");
  await expect(call.locator(".state")).toHaveText("Call ended");
  await expect(call.locator(".active")).toHaveCount(0);
  await expect(call.locator(".total")).toHaveText("2 participants");
  // finished: everyone the call had, and no hang up button
  await expect.poll(people).toEqual(["@alice:example.org", "@bob:example.org"]);
  await expect(call.getByRole("button", { name: "Hang up" })).toHaveCount(0);

  // expanded: every member event of the call; stays open while the call changes
  const events = call.locator(".events");
  await events.getByText("4 events").click();
  await expect(events.locator(".event .summary")).toHaveText(["join · member a", "join · member b", "leave · member a", "leave · member b"]);
});

test("leaving twice: the call is finished and the second leave is ignored", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  const kinds = () => widget.locator(".item").evaluateAll((items) => items.map((i) => i.getAttribute("data-kind")));
  const call = widget.locator('.item[data-kind="call"]');

  await send(page, member("a", "join"));
  await send(page, member("a", "leave"));
  await send(page, member("a", "leave"));
  await expect.poll(kinds).toEqual(["date", "call_started", "call", "raw"]);
  await expect(call.locator(".state")).toHaveText("Call ended");
  await expect(call).toContainText("[2]");
});

test("the expanded events of a call stay open when the call changes", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  const call = widget.locator('.item[data-kind="call"]');

  await send(page, member("a", "join"));
  await call.locator(".events").getByText("1 event").click();
  await send(page, member("a", "leave"));
  await expect(call.locator(".events .event")).toHaveCount(2);
});

test("two users with the same member id: the call ends only when both left", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  const call = widget.locator('.item[data-kind="call"]');

  await send(page, member("same", "join"));
  await send(page, member("same", "join", "@bob:example.org"));
  await send(page, member("same", "leave"));
  await expect(call).toContainText("[3]");
  await expect(call.locator(".state")).toHaveText("Ongoing call");

  await send(page, member("same", "leave", "@bob:example.org"));
  await expect(call).toContainText("[4]");
  await expect(call.locator(".state")).toHaveText("Call ended");
});
