import { expect, test } from "@playwright/test";

import { openWidget, send } from "./host";

test("a sticker is downloaded through the widget API and shown bare, or stays a placeholder", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");

  // a demo file of the host's DevBackend media repository: the bare image, the description as alt text
  await send(page, {
    type: "m.sticker",
    content: { body: "Party parrot", url: "mxc://example.org/demo-tiles", info: { mimetype: "image/png", w: 128, h: 128 } },
  });
  const loaded = widget.locator('.item[data-kind="sticker"]:has(.sticker[data-mxc="mxc://example.org/demo-tiles"])');
  await expect(loaded.locator(".sticker")).toHaveAttribute("data-state", "loaded");
  const image = loaded.locator(".sticker img");
  await expect(image).toHaveAttribute("alt", "Party parrot");
  await expect(image).toHaveAttribute("src", /^blob:/);
  await expect(loaded.locator(".sticker-caption")).toHaveCount(0);

  // a file the host doesn't have: the placeholder, labelled, with the description as caption
  await send(page, {
    type: "m.sticker",
    content: { body: "Party parrot", url: "mxc://example.org/missing-parrot", info: { mimetype: "image/png", w: 128, h: 128 } },
  });
  const missing = widget.locator('.item[data-kind="sticker"]:has(.sticker[data-mxc="mxc://example.org/missing-parrot"])');
  const box = missing.locator(".sticker");
  await expect(box).toHaveAttribute("data-state", "placeholder");
  await expect(box).toHaveAttribute("aria-label", /^Sticker: Party parrot, .*not loaded$/);
  await expect(box).toHaveAttribute("title", /128×128[\s\S]*mxc:\/\/example\.org\/missing-parrot/);
  await expect(missing.locator(".sticker-caption")).toHaveText("Party parrot");
});
