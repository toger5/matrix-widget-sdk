import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { itemOf, sticker } from "./fixtures";
import { MediaUrlContext } from "./MediaUrlContext";
import { StickerItemView, stickerBox } from "./StickerItemView";

describe("stickerBox", () => {
  it("raises a tiny sticker's long side to 64 px", () => {
    expect(stickerBox(24, 24)).toEqual({ width: 64, height: 64, known: true });
  });
  it("lowers a large sticker's long side to 160 px, keeping its ratio", () => {
    expect(stickerBox(512, 256)).toEqual({ width: 160, height: 80, known: true });
  });
  it("clamps a very wide ratio to 3:1", () => {
    expect(stickerBox(600, 40)).toEqual({ width: 160, height: 53, known: true });
  });
  it("clamps a very tall ratio to 1:3", () => {
    expect(stickerBox(10, 300)).toEqual({ width: 53, height: 160, known: true });
  });
  it("keeps a size within the bounds as it is", () => {
    expect(stickerBox(96, 128)).toEqual({ width: 96, height: 128, known: true });
    expect(stickerBox(128, 128)).toEqual({ width: 128, height: 128, known: true });
  });
  it("is a 120 px square when the size is unknown or invalid", () => {
    const unknown = { width: 120, height: 120, known: false };
    expect(stickerBox(undefined, undefined)).toEqual(unknown);
    expect(stickerBox(100, undefined)).toEqual(unknown);
    expect(stickerBox(0, 100)).toEqual(unknown);
    expect(stickerBox(-5, 100)).toEqual(unknown);
  });
});

describe("StickerItemView's downloads", () => {
  // Asking the widget's resolver starts a download (MediaDownloads.url): the thumbnail is asked
  // for only when there is no original to show.
  const asked = (content: { url?: string; info?: Record<string, unknown> }, resolved: Record<string, string> = {}) => {
    const mxcs: string[] = [];
    const resolve = (mxc: string) => (mxcs.push(mxc), resolved[mxc]);
    // the view model makes no sticker item without a URL; the view still copes with one
    const parsed = itemOf("sticker", [sticker("Party parrot", content.url ?? "mxc://x/dropped", content.info)]);
    const item = content.url === undefined ? { ...parsed, media: { ...parsed.media, url: undefined } } : parsed;
    const html = renderToStaticMarkup(createElement(MediaUrlContext.Provider, { value: resolve }, createElement(StickerItemView, { item })));
    return { mxcs, html };
  };
  const info = { w: 128, h: 128, thumbnail_url: "mxc://x/thumb" };

  it("asks only for the original when there is one", () => {
    expect(asked({ url: "mxc://x/parrot", info }).mxcs).toEqual(["mxc://x/parrot"]);
    expect(asked({ url: "mxc://x/parrot", info }, { "mxc://x/parrot": "data:image/png;base64," }).mxcs).toEqual(["mxc://x/parrot"]);
  });
  it("shows the thumbnail when there is no original", () => {
    const { mxcs, html } = asked({ info }, { "mxc://x/thumb": "data:image/png;base64,AA" });
    expect(mxcs).toEqual(["mxc://x/thumb"]);
    expect(html).toContain('data-state="loaded"');
  });
});
