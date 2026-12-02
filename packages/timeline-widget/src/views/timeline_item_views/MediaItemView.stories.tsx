import type { Meta, StoryObj } from "@storybook/react-vite";

import { at, BOB, event, fileUrl, imageUrl, ItemsStory, ItemStory, itemOf, media, MediaUrls, message, silentWav } from "./fixtures";
import { MediaItemView } from "./MediaItemView";

const meta = {
  title: "Timeline items/media",
  component: MediaItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof MediaItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

const photo = { body: "IMG_2041.jpg", url: "mxc://example.org/photo", info: { mimetype: "image/jpeg", size: 421_888, w: 1600, h: 1067 } };
const clip = { body: "clip.mp4", url: "mxc://example.org/clip", info: { mimetype: "video/mp4", size: 4_404_019, w: 1280, h: 720, duration: 65_000 } };
const voice = { body: "Voice message.ogg", url: "mxc://example.org/voice", info: { mimetype: "audio/ogg", size: 52_000, duration: 4_000 } };
const report = { body: "report-q3.pdf", url: "mxc://example.org/report", info: { mimetype: "application/pdf", size: 2_097_152 } };

/** A landscape photo, not loaded (yet): its placeholder. */
export const Image: Story = { args: { item: itemOf("media", [media("m.image", photo)]) } };

export const ImagePortrait: Story = {
  args: { item: itemOf("media", [media("m.image", { body: "portrait.jpg", url: "mxc://example.org/portrait", info: { mimetype: "image/jpeg", size: 734_003, w: 1080, h: 1440 } })]) },
};

/** `body` differs from `filename`: it is a caption (spec v1.10), shown under the media. */
export const ImageWithCaption: Story = { args: { item: itemOf("media", [media("m.image", { ...photo, filename: "IMG_2041.jpg", body: "Sunset at the lake" })]) } };

/** The URL context resolves the image (here a local `data:` URL). */
export const ImageLoaded: Story = {
  args: { item: itemOf("media", [media("m.image", { ...photo, filename: "IMG_2041.jpg", body: "Sunset at the lake" })]) },
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/photo": imageUrl(1600, 1067, 30) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

/** No `info`: the fallback ratio (4:3) and width. */
export const ImageWithoutDimensions: Story = { args: { item: itemOf("media", [media("m.image", { body: "screenshot.png", url: "mxc://example.org/screenshot" })]) } };

/** 5:1, clamped to 2.4:1 (cover-cropped once loaded). */
export const Panorama: Story = {
  args: { item: itemOf("media", [media("m.image", { body: "panorama.jpg", url: "mxc://example.org/panorama", info: { mimetype: "image/jpeg", size: 3_250_000, w: 4000, h: 800 } })]) },
};

/** 48×48: at least 160 px wide, so the placeholder fits. */
export const SmallImage: Story = {
  args: { item: itemOf("media", [media("m.image", { body: "favicon.png", url: "mxc://example.org/favicon", info: { mimetype: "image/png", size: 1_204, w: 48, h: 48 } })]) },
};

/** Loaded: shown at its own 48×48, not upscaled to the placeholder's minimum. */
export const SmallImageLoaded: Story = {
  args: SmallImage.args,
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/favicon": imageUrl(48, 48, 280) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

export const Video: Story = { args: { item: itemOf("media", [media("m.video", clip, { sender: BOB })]) } };

/** Only the thumbnail resolves: the poster with the play badge and the duration, not playable. */
export const VideoPoster: Story = {
  args: { item: itemOf("media", [media("m.video", { ...clip, info: { ...clip.info, thumbnail_url: "mxc://example.org/clip-thumb" } }, { sender: BOB })]) },
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/clip-thumb": imageUrl(1280, 720, 190) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

export const Audio: Story = { args: { item: itemOf("media", [media("m.audio", voice)]) } };

/** The URL context resolves the audio: the play button works (4 s of silence). */
export const AudioLoaded: Story = {
  args: Audio.args,
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/voice": silentWav(4000) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

export const File: Story = { args: { item: itemOf("media", [media("m.file", report)]) } };

/** The URL context resolves the file: the download link is enabled. */
export const FileLoaded: Story = {
  args: File.args,
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/report": fileUrl("Q3 report") }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

/** An encrypted file: its URI is `file.url`; a lock in the meta line. */
export const EncryptedFile: Story = {
  args: { item: itemOf("media", [media("m.file", { body: "slides.pdf", file: { url: "mxc://example.org/encrypted", key: {}, iv: "", hashes: {}, v: "v2" }, info: { mimetype: "application/pdf", size: 2_097_152 } })]) },
};

/** An encrypted image: a lock chip on the placeholder. */
export const EncryptedImage: Story = {
  args: { item: itemOf("media", [media("m.image", { body: "IMG_2077.jpg", file: { url: "mxc://example.org/encrypted-photo", key: {}, iv: "", hashes: {}, v: "v2" }, info: { mimetype: "image/jpeg", size: 389_120, w: 1200, h: 900 } })]) },
};

/** The name keeps its end (the extension) and shrinks in the middle; screen readers and copying get the whole name. */
export const LongFileName: Story = {
  args: {
    item: itemOf("media", [
      media("m.file", {
        body: "2026-11-27 Quarterly planning meeting notes – final v3 (approved).docx",
        url: "mxc://example.org/notes",
        info: { mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 48_640 },
      }),
    ]),
  },
};

/** The caption was edited: the latest edit is shown, its event is part of the item. */
export const EditedCaption: Story = {
  args: {
    item: (() => {
      const original = media("m.image", { ...photo, filename: "IMG_2041.jpg", body: "Sunset" });
      const edit = event({ content: { msgtype: "m.image", body: "* Sunset at the lake", "m.new_content": { msgtype: "m.image", ...photo, filename: "IMG_2041.jpg", body: "Sunset at the lake" }, "m.relates_to": { rel_type: "m.replace", event_id: original.event_id } } });
      return itemOf("media", [original, edit]);
    })(),
  },
};

/** Media among messages: the rows share the message rhythm. */
export const InContext: Story = {
  args: Image.args,
  render: () => (
    <ItemsStory
      events={[
        message("Photos from yesterday are up", { origin_server_ts: at(0) }),
        media("m.image", { ...photo, filename: "IMG_2041.jpg", body: "Sunset at the lake" }, { origin_server_ts: at(1) }),
        media("m.file", report, { origin_server_ts: at(2) }),
        message("Nice! I'll have a look at the report tonight.", { sender: BOB, origin_server_ts: at(5) }),
      ]}
    />
  ),
};
