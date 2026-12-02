import { expect, test } from "@playwright/test";

import { openWidget, send } from "./host";

test("a gallery (MSC4274) is one message: grid, caption and the folded item list", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");

  await send(page, {
    type: "m.room.message",
    content: {
      msgtype: "m.gallery",
      body: "FOSDEM",
      itemtypes: [
        { itemtype: "m.image", body: "a.jpg", url: "mxc://example.org/missing-a" },
        { itemtype: "m.video", body: "b.mp4", url: "mxc://example.org/missing-b", info: { duration: 65_000 } },
      ],
    },
  });
  const item = widget.locator('.item[data-kind="gallery"]').last();
  await expect(item.locator(".body")).toHaveText("FOSDEM");
  await expect(item.locator(".gallery-tile")).toHaveCount(2);
  await expect(item.locator(".gallery-details summary")).toHaveText("2 items");
  await expect(item.locator(".gallery-items li")).toHaveText(["a.jpg · Image mxc://example.org/missing-a", "b.mp4 · Video · 1:05 mxc://example.org/missing-b"]);
});

test("the unstable msgtype; images load, a video tile shows only its thumbnail, item captions on tiles", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");

  // demo files of the host's DevBackend media repository
  await send(page, {
    type: "m.room.message",
    content: {
      msgtype: "dm.filament.gallery",
      body: "",
      itemtypes: [
        { itemtype: "m.image", filename: "landscape.png", body: "The view", url: "mxc://example.org/demo-landscape", info: { mimetype: "image/png", w: 640, h: 360 } },
        // the "video" file exists too, but a tile never downloads or plays it
        { itemtype: "m.video", body: "tiles.mp4", url: "mxc://example.org/demo-tiles", info: { mimetype: "video/mp4", thumbnail_url: "mxc://example.org/demo-landscape" } },
      ],
    },
  });
  const item = widget.locator('.item[data-kind="gallery"]').last();
  await expect(item.locator(".body")).toHaveCount(0);
  const [image, video] = [item.locator(".gallery-tile").nth(0), item.locator(".gallery-tile").nth(1)];
  await expect(image.locator(".media-frame")).toHaveAttribute("data-state", "loaded");
  await expect(image.locator("img")).toHaveAttribute("alt", "landscape.png");
  await expect(image.locator(".gallery-tile-caption")).toHaveText("The view");
  await expect(video.locator(".media-frame")).toHaveAttribute("data-state", "poster");
  await expect(video.locator("video")).toHaveCount(0);
});
