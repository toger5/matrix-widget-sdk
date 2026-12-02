import { expect, test } from "@playwright/test";

import { openWidget, send } from "./host";

const text = (body: string) => ({ msgtype: "m.text", body });

test("messages, edits and threads become timeline items", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  const item = (kind: string) => widget.locator(`.item[data-kind="${kind}"]`);

  const root = await send(page, { type: "m.room.message", content: text("helo") });
  await expect(item("message").filter({ hasText: "helo" })).toBeVisible();

  await send(page, { type: "m.room.message", content: { ...text("* hello"), "m.new_content": text("hello"), "m.relates_to": { rel_type: "m.replace", event_id: root } } });
  await expect(item("message").filter({ hasText: "hello (edited)" })).toContainText("[2]");

  await send(page, { type: "m.room.message", sender: "@bob:example.org", content: { ...text("a reply"), "m.relates_to": { rel_type: "m.thread", event_id: root } } });
  await expect(item("thread_start").locator(".body")).toHaveText("hello (edited)");
  // the root's hint: "1 reply", a button that opens the thread
  const hint = item("thread_start").locator(".thread-hint");
  await expect(hint).toHaveAccessibleName(/^1 reply, view thread$/);
  await expect(hint).toHaveAttribute("aria-expanded", "false");
  const tail = item("thread_tail");
  await expect(tail.locator(".thread-tail .replies")).toHaveText("1 reply");
  await expect(tail.locator(".latest .sender")).toHaveText("bob");
  await expect(tail.locator(".latest")).toContainText("a reply");
  // the context line names the thread by its root, edit applied
  await expect(tail.locator(".thread-tail .context .root")).toHaveText(/: hello$/);
  await expect(item("message")).toHaveCount(0);
  await expect(item("date")).toHaveCount(1);

  // a new reply moves the tail below the messages sent since
  await send(page, { type: "m.room.message", content: text("in the main timeline") });
  const kinds = () => widget.locator(".item").evaluateAll((items) => items.map((i) => i.getAttribute("data-kind")));
  await expect.poll(kinds).toEqual(["date", "thread_start", "thread_tail", "message"]);
  await send(page, { type: "m.room.message", sender: "@carol:example.org", content: { ...text("another reply"), "m.relates_to": { rel_type: "m.thread", event_id: root } } });
  await expect.poll(kinds).toEqual(["date", "thread_start", "message", "thread_tail"]);
  await expect(tail.locator(".thread-tail .replies")).toHaveText("2 replies");
  await expect(tail.locator(".latest .sender")).toHaveText("carol");

  // expanded: every reply of the thread, oldest first
  const events = item("thread_tail").locator(".events");
  await expect(events.locator(".event").first()).toBeHidden();
  await events.getByText("2 events").click();
  await expect(events.locator(".event")).toHaveCount(2);
  await expect(events.locator(".event").nth(0)).toContainText("@bob:example.org m.room.message reply: a reply");
  await expect(events.locator(".event").nth(1)).toContainText("@carol:example.org m.room.message reply: another reply");

  // the thread in the extra panel: every reply, oldest first, live; Escape closes it and gives the focus back
  await tail.locator(".thread-tail").click();
  const panel = widget.locator(".extra-panel");
  await expect(panel).toBeVisible();
  await expect(tail.locator(".thread-tail-button")).toHaveAttribute("aria-expanded", "true");
  const panelReplies = panel.locator(".thread-replies .reply");
  await expect(panelReplies).toHaveCount(2);
  await expect(panelReplies.nth(0)).toContainText("bob");
  await expect(panelReplies.nth(0)).toContainText("a reply");
  await expect(panelReplies.nth(1)).toContainText("carol");
  await expect(panelReplies.nth(1)).toContainText("another reply");
  await send(page, { type: "m.room.message", sender: "@dave:example.org", content: { ...text("a third reply"), "m.relates_to": { rel_type: "m.thread", event_id: root } } });
  await expect(panelReplies).toHaveCount(3);
  await expect(panelReplies.nth(2)).toContainText("a third reply");
  await panel.press("Escape");
  await expect(panel).toBeHidden();
  await expect(tail.locator(".thread-tail-button")).toBeFocused();

  // the root's hint opens the same thread (now 3 replies); closing gives the focus back to it
  await expect(hint).toHaveAccessibleName(/^3 replies/);
  await hint.click();
  await expect(panel.locator(".thread-replies .reply")).toHaveCount(3);
  await expect(hint).toHaveAttribute("aria-expanded", "true");
  await expect(tail.locator(".thread-tail-button")).toHaveAttribute("aria-expanded", "true");
  await panel.press("Escape");
  await expect(panel).toBeHidden();
  await expect(hint).toBeFocused();

  // an image reply (a demo file of the host's DevBackend): a thumbnail on the tail's card, the image in the panel
  await send(page, {
    type: "m.room.message",
    sender: "@bob:example.org",
    content: { msgtype: "m.image", body: "landscape.png", url: "mxc://example.org/demo-landscape", info: { mimetype: "image/png", w: 640, h: 360 }, "m.relates_to": { rel_type: "m.thread", event_id: root } },
  });
  await expect(tail.locator(".latest .body")).toHaveText("sent an image");
  await expect(tail.locator(".latest .reply-thumb img")).toHaveAttribute("src", /^blob:/);
  await hint.click();
  const imageReply = panel.locator(".thread-replies .reply").nth(3);
  await expect(imageReply.locator(".sender")).toHaveText("bob");
  const frame = imageReply.locator('.media-frame[data-mxc="mxc://example.org/demo-landscape"]');
  await expect(frame).toHaveAttribute("data-state", "loaded");
  const image = frame.getByRole("img", { name: "landscape.png" });
  await expect(image).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  // no type chip or file name as text: the image is the message
  await expect(imageReply.locator(".msgtype")).toHaveCount(0);
});
