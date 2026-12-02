import type { Meta, StoryObj } from "@storybook/react-vite";

import type { MatrixEvent } from "../../timeline/events";
import { at, BOB, event, fileUrl, gallery, imageUrl, ItemsStory, ItemStory, itemOf, MediaUrls, message } from "./fixtures";
import { GalleryItemView } from "./GalleryItemView";

const meta = {
  title: "Timeline items/gallery",
  component: GalleryItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof GalleryItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** `fosdem-<n>.jpg`, 1600×1200 unless given; `encrypted` puts the URI in `file.url`. */
const image = (
  n: number,
  {
    w = 1600,
    h = 1200,
    size = 30_000 + n * 1000,
    caption,
    encrypted = false,
  }: {
    w?: number;
    h?: number;
    size?: number;
    caption?: string;
    encrypted?: boolean;
  } = {},
) => {
  const url = `mxc://example.org/fosdem${n}`;
  return {
    itemtype: "m.image",
    ...(caption !== undefined ? { filename: `fosdem-${n}.jpg`, body: caption } : { body: `fosdem-${n}.jpg` }),
    ...(encrypted ? { file: { url, key: {}, iv: "", hashes: {}, v: "v2" } } : { url }),
    info: { mimetype: "image/jpeg", size, w, h },
  };
};
const images = (n: number) => Array.from({ length: n }, (_, i) => image(i + 1));
const talk = {
  itemtype: "m.video",
  body: "talk.mp4",
  url: "mxc://example.org/talk",
  info: {
    mimetype: "video/mp4",
    size: 48_234_496,
    duration: 1_500_000,
    w: 1920,
    h: 1080,
    thumbnail_url: "mxc://example.org/talk-thumb",
  },
};
const qa = {
  itemtype: "m.audio",
  body: "q-and-a.ogg",
  url: "mxc://example.org/qa",
  info: { mimetype: "audio/ogg", size: 2_400_000, duration: 300_000 },
};
const slides = {
  itemtype: "m.file",
  filename: "slides.pdf",
  body: "The slides",
  url: "mxc://example.org/slides",
  info: { mimetype: "application/pdf", size: 2_097_152 },
};

/** Two images side by side; the portrait one is cropped to its half. */
export const TwoImages: Story = {
  args: {
    item: itemOf("gallery", [gallery("Sunset at the beach", [image(1), image(2, { w: 1200, h: 1600 })])]),
  },
};

/** The example of MSC4274: one big tile, two stacked. */
export const ThreeImages: Story = {
  args: {
    item: itemOf("gallery", [gallery("Checkout my photos from FOSDEM 2025", images(3))]),
  },
};

export const FourImages: Story = {
  args: { item: itemOf("gallery", [gallery("Team dinner", images(4))]) },
};

/** 2×2 with "+3" on the fourth tile; it shows every tile (shot with `click=.gallery-more`). */
export const SevenImages: Story = {
  args: { item: itemOf("gallery", [gallery("All of day two", images(7))]) },
};

/** 2×2 with "+3" on the fourth tile and a file below the grid: expanded, "Show less" sits between the grid and the card (shot with `click=.gallery-more`). */
export const SevenImagesAndFile: Story = {
  args: { item: itemOf("gallery", [gallery("All of day two, and the schedule", [...images(7), slides])]) },
};

/** Items with captions of their own: a chip on each tile (the whole caption in its title), the file name as alt text. */
export const ThreeImagesWithCaptions: Story = {
  args: {
    item: itemOf("gallery", [
      gallery("Checkout my photos from FOSDEM 2025", [
        image(1, { caption: "Our booth on Saturday morning, before the crowds" }),
        image(2, { caption: "The crowd" }),
        image(3),
      ]),
    ]),
  },
};

/** A single image: like a media message. */
export const OneImage: Story = {
  args: {
    item: itemOf("gallery", [gallery("Just this one", [image(1, { w: 1200, h: 1600 })])]),
  },
};

/** Items of every media type, the file with a caption of its own: images and videos in the grid, the rest as cards. */
export const Mixed: Story = {
  args: {
    item: itemOf("gallery", [gallery("Everything from the talk", [image(1), talk, qa, slides])]),
  },
};

/** No images or videos: only cards. */
export const OnlyFiles: Story = {
  args: {
    item: itemOf("gallery", [
      gallery("Docs for the release", [
        {
          itemtype: "m.file",
          body: "release-notes.pdf",
          url: "mxc://example.org/notes",
          info: { mimetype: "application/pdf", size: 184_320 },
        },
        {
          itemtype: "m.file",
          body: "build-artifacts.zip",
          url: "mxc://example.org/build",
          info: { mimetype: "application/zip", size: 73_400_320 },
        },
      ]),
    ]),
  },
};

/** The unstable msgtype `dm.filament.gallery`, without a caption: no caption line. */
export const UnstableWithoutCaption: Story = {
  args: {
    item: itemOf("gallery", [gallery("", [image(1), image(2)], { msgtype: "dm.filament.gallery" })]),
  },
};

/** Encrypted items (`file.url`): lock chips on the tiles, a lock in the card. */
export const Encrypted: Story = {
  args: {
    item: itemOf("gallery", [
      gallery("Passport scans", [
        image(1, { encrypted: true }),
        image(2, { encrypted: true }),
        {
          itemtype: "m.file",
          body: "contract.pdf",
          file: {
            url: "mxc://example.org/contract",
            key: {},
            iv: "",
            hashes: {},
            v: "v2",
          },
          info: { mimetype: "application/pdf", size: 312_000 },
        },
      ]),
    ]),
  },
};

/** No `info` (no size: no total in the summary) and a very long file name. */
export const NoInfoLongNames: Story = {
  args: {
    item: itemOf("gallery", [
      gallery("Exports", [
        {
          itemtype: "m.image",
          body: "screenshot.png",
          url: "mxc://example.org/screenshot",
        },
        {
          itemtype: "m.image",
          body: "2026-11-27 whiteboard photo from the quarterly planning session, left half (final).jpg",
          url: "mxc://example.org/whiteboard",
        },
        {
          itemtype: "m.file",
          body: "2026-11-27 quarterly planning session – notes, decisions and action items v3.docx",
          url: "mxc://example.org/notes",
        },
      ]),
    ]),
  },
};

/** The caption was edited (`m.new_content` is a gallery): the latest edit is shown with "(edited)". */
export const EditedCaption: Story = {
  args: {
    item: (() => {
      const original = gallery("Team diner", images(2));
      const edit: MatrixEvent = event({
        content: {
          msgtype: "m.gallery",
          body: "* Team dinner",
          "m.new_content": {
            msgtype: "m.gallery",
            body: "Team dinner",
            itemtypes: images(2),
          },
          "m.relates_to": {
            rel_type: "m.replace",
            event_id: original.event_id,
          },
        },
      });
      return itemOf("gallery", [original, edit]);
    })(),
  },
};

/**
 * Every item resolves (local `data:` URLs), the video too: its tile still shows only the thumbnail
 * (a poster; tiles are never players), the file is downloadable.
 */
export const Loaded: Story = {
  args: {
    item: itemOf("gallery", [gallery("Everything from the talk", [image(1), image(2, { w: 1200, h: 1600 }), talk, image(4, { w: 1600, h: 900 }), image(5), slides])]),
  },
  render: ({ item }) => (
    <MediaUrls
      urls={{
        "mxc://example.org/fosdem1": imageUrl(1600, 1200, 20),
        "mxc://example.org/fosdem2": imageUrl(1200, 1600, 300),
        "mxc://example.org/talk": imageUrl(1920, 1080, 0),
        "mxc://example.org/talk-thumb": imageUrl(1920, 1080, 190),
        "mxc://example.org/fosdem4": imageUrl(1600, 900, 100),
        "mxc://example.org/fosdem5": imageUrl(1600, 1200, 250),
        "mxc://example.org/slides": fileUrl("The slides"),
      }}
    >
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

/** Only "(edited)" where the caption would be: the edit removed the caption. */
export const EditedWithoutCaption: Story = {
  args: {
    item: (() => {
      const original = gallery("Team diner", images(2));
      const edit: MatrixEvent = event({
        content: {
          msgtype: "m.gallery",
          body: "* ",
          "m.new_content": { msgtype: "m.gallery", body: "", itemtypes: images(2) },
          "m.relates_to": { rel_type: "m.replace", event_id: original.event_id },
        },
      });
      return itemOf("gallery", [original, edit]);
    })(),
  },
};

/** No usable items (an unknown item without `body` is left out): "empty gallery", no item list. */
export const EmptyGallery: Story = {
  args: { item: itemOf("gallery", [gallery("Nothing here", [{ itemtype: "org.junk" }])]) },
};

/** A gallery among messages: the rows share the message rhythm. */
export const InConversation: Story = {
  args: ThreeImages.args,
  render: () => (
    <ItemsStory
      events={[
        message("Anyone got pictures from the booth?", {
          sender: BOB,
          origin_server_ts: at(0),
        }),
        gallery("Checkout my photos from FOSDEM 2025", images(3), {
          origin_server_ts: at(2),
        }),
        message("Great shots, thanks!", {
          sender: BOB,
          origin_server_ts: at(4),
        }),
      ]}
    />
  ),
};
