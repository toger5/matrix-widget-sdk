import { expect, test } from "@playwright/test";

import { openWidget, send } from "./host";

test("media is downloaded through the widget API (download_file) and shown", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");

  // a demo file of the host's DevBackend media repository
  await send(page, {
    type: "m.room.message",
    content: { msgtype: "m.image", body: "landscape.png", url: "mxc://example.org/demo-landscape", info: { mimetype: "image/png", w: 640, h: 360 } },
  });
  const frame = widget.locator('.item[data-kind="media"] .media-frame');
  await expect(frame).toHaveAttribute("data-state", "loaded");
  const image = frame.locator("img");
  await expect(image).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);

  // a file the host doesn't have stays a placeholder
  await send(page, { type: "m.room.message", content: { msgtype: "m.image", body: "gone.png", url: "mxc://example.org/missing", info: { w: 100, h: 100 } } });
  await expect(widget.locator('.item[data-kind="media"] .media-frame').nth(1)).toHaveAttribute("data-state", "placeholder");
});
