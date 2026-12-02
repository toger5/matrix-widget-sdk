import type { Meta, StoryObj } from "@storybook/react-vite";

import type { MatrixEvent } from "../../timeline/events";
import { ALICE, at, BOB, event, ItemsStory, ItemStory, itemOf, LONG, MediaUrls, message, sticker } from "./fixtures";
import { StickerItemView } from "./StickerItemView";

const meta = {
  title: "Timeline items/sticker",
  component: StickerItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof StickerItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A sticker as an SVG `data:` URL, `w`×`h`, transparent around a smiling face in `hue` (a round
 * face, an oval one when not square): shows that a loaded sticker has no background.
 */
const stickerUrl = (w: number, h: number, hue: number) => {
  const rx = w / 2 - 4;
  const ry = h / 2 - 4;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(rx, ry);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><radialGradient id="g" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="hsl(${hue} 100% 78%)"/><stop offset="1" stop-color="hsl(${hue - 25} 90% 52%)"/></radialGradient></defs>
<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#g)" stroke="hsl(${hue - 30} 70% 35%)" stroke-width="3"/>
<ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.2}" rx="${r * 0.09}" ry="${r * 0.14}" fill="hsl(${hue - 40} 60% 18%)"/>
<ellipse cx="${cx + r * 0.35}" cy="${cy - r * 0.2}" rx="${r * 0.09}" ry="${r * 0.14}" fill="hsl(${hue - 40} 60% 18%)"/>
<path d="M ${cx - r * 0.45} ${cy + r * 0.2} Q ${cx} ${cy + r * 0.75} ${cx + r * 0.45} ${cy + r * 0.2}" fill="none" stroke="hsl(${hue - 40} 60% 18%)" stroke-width="${Math.max(2, r * 0.08)}" stroke-linecap="round"/>
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const parrot = () => sticker("Party parrot", "mxc://example.org/parrot", { w: 128, h: 128, mimetype: "image/png", size: 18_432 }, { sender: BOB });

/** Not loaded (yet): a soft placeholder in the sticker's size, its description below. */
export const Default: Story = { args: { item: itemOf("sticker", [parrot()]) } };

/** The URL context resolves the sticker: the bare image (transparent corners on the timeline), the description only as alt text. */
export const Loaded: Story = {
  args: Default.args,
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/parrot": stickerUrl(128, 128, 48) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

/** 320×160: capped to 160×80, the ratio kept. */
export const LoadedWide: Story = {
  args: { item: itemOf("sticker", [sticker("Wide grin", "mxc://example.org/grin", { w: 320, h: 160, mimetype: "image/svg+xml", size: 2_048 }, { sender: BOB })]) },
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/grin": stickerUrl(320, 160, 140) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

/** Without `info`: a 120 px square, no dimensions or size in the title. */
export const WithoutInfo: Story = { args: { item: itemOf("sticker", [sticker("Thumbs up", "mxc://example.org/thumbs")]) } };

/** Without `info`, loaded: the image's natural size decides (96×64 here). */
export const WithoutInfoLoaded: Story = {
  args: WithoutInfo.args,
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/thumbs": stickerUrl(96, 64, 200) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

/** A long description and a long name: the name ellipsizes, the caption is clamped to 2 lines (all of it in the label). */
export const LongDescription: Story = {
  args: {
    item: itemOf("sticker", [
      sticker(
        "A very excited cartoon parrot with rainbow feathers bobbing its head to music at a party, confetti flying everywhere, while a disco ball spins slowly above the dance floor and everybody cheers",
        "mxc://example.org/long",
        { w: 128, h: 128, mimetype: "image/png", size: 40_960 },
        { sender: LONG },
      ),
    ]),
  },
};

/** An encrypted sticker: the URI in `file.url` (with the key to decrypt it) instead of `url`. */
const encryptedSticker = (body: string, url: string, info: Record<string, unknown>, fields: Partial<MatrixEvent> = {}) =>
  event({
    type: "m.sticker",
    ...fields,
    content: { body, file: { url, v: "v2", key: { kty: "oct", alg: "A256CTR", k: "…", key_ops: ["encrypt", "decrypt"], ext: true }, iv: "…", hashes: { sha256: "…" } }, info },
  });

/** Encrypted (`file.url`): a portrait box with the lock; "encrypted" in the label and the title. */
export const Encrypted: Story = {
  args: { item: itemOf("sticker", [encryptedSticker("Cat wave", "mxc://example.org/cat", { w: 96, h: 128, mimetype: "image/png", size: 12_800 }, { sender: ALICE })]) },
};

/** 24×24 is shown at 64 px (a smaller icon and lock when encrypted); 600×40 is clamped to 3:1 (160×53). */
export const OddSizes: Story = {
  args: Default.args,
  render: () => (
    <ItemsStory
      events={[
        sticker("Tiny heart", "mxc://example.org/heart", { w: 24, h: 24 }, { sender: BOB }),
        encryptedSticker("Tiny secret", "mxc://example.org/secret", { w: 32, h: 32 }, { sender: BOB, origin_server_ts: at(1) }),
        sticker("Banner", "mxc://example.org/banner", { w: 600, h: 40 }, { sender: BOB, origin_server_ts: at(2) }),
      ]}
    />
  ),
};

/** Odd sizes loaded: the images are contained in their boxes, nothing cropped. */
export const OddSizesLoaded: Story = {
  args: Default.args,
  render: () => (
    <MediaUrls urls={{ "mxc://example.org/heart": stickerUrl(24, 24, 0), "mxc://example.org/banner": stickerUrl(600, 40, 280) }}>
      <ItemsStory
        events={[
          sticker("Tiny heart", "mxc://example.org/heart", { w: 24, h: 24 }, { sender: BOB }),
          sticker("Banner", "mxc://example.org/banner", { w: 600, h: 40 }, { sender: BOB, origin_server_ts: at(1) }),
        ]}
      />
    </MediaUrls>
  ),
};

/** Between text messages: the same rhythm, loaded and not. */
export const InContext: Story = {
  args: Default.args,
  render: () => (
    <MediaUrls urls={{ "mxc://example.org/parrot": stickerUrl(128, 128, 48) }}>
      <ItemsStory
        events={[
          message("Who's coming to the party tonight?", { sender: ALICE }),
          parrot(),
          message("Me! Bringing snacks.", { sender: BOB, origin_server_ts: at(1) }),
          sticker("Thumbs up", "mxc://example.org/thumbs", { w: 96, h: 96 }, { sender: ALICE, origin_server_ts: at(2) }),
        ]}
      />
    </MediaUrls>
  ),
};
