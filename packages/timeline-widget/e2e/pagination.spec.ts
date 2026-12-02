import { expect, test } from "@playwright/test";

import { openWithHistory, ROOM } from "./host";

test("scrolling up loads older events from the cache, then paginates", async ({ page }) => {
  const widget = await openWithHistory(page, 120);
  await expect(widget.locator("#status")).toHaveText("ready");
  const messages = widget.locator('.item[data-kind="message"]');
  const pagination = widget.locator(".pagination");
  const scrollToTop = () => widget.locator(".scroller").evaluate((el) => (el.scrollTop = 0));

  // the newest page, scrolled to the bottom
  await expect(messages.last()).toContainText("message 120");
  await expect(messages.last()).toBeInViewport();
  expect(await messages.count()).toBeLessThan(120);

  // scrolling up reads the rest of the cache, then asks the host to paginate
  await expect(async () => {
    await scrollToTop();
    await expect(pagination).toHaveAttribute("data-status", "paginating", { timeout: 500 });
  }).toPass();
  await expect(messages).toHaveCount(120);
  await expect(messages.first()).toContainText("message 1");

  // the DevBackend's "Resolve": 10 older messages, and the room starts there
  await page.evaluate((roomId) => window.widgetHost!.dispatch({ type: "mock/resolvePagination", roomId, count: 10, startReached: true }), ROOM);
  await expect(async () => {
    await scrollToTop();
    await expect(pagination).toHaveAttribute("data-status", "start", { timeout: 500 });
  }).toPass();
  await expect(messages).toHaveCount(130);
});

test("loading older events keeps the reader's position", async ({ page }) => {
  const widget = await openWithHistory(page, 120);
  const messages = widget.locator('.item[data-kind="message"]');
  await expect(messages.last()).toContainText("message 120");
  const before = await messages.count();
  const oldest = messages.first();
  const oldestText = await oldest.textContent();

  await widget.locator(".scroller").evaluate((el) => (el.scrollTop = 0));
  await expect.poll(() => messages.count()).toBeGreaterThan(before);
  // the item that was at the top is still in view, older ones were added above it
  await expect(messages.filter({ hasText: oldestText! })).toBeInViewport();
});
