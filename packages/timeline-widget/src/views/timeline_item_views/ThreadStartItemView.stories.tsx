import type { Meta, StoryObj } from "@storybook/react-vite";

import { ALICE, at, BOB, CAROL, edit, gallery, imageUrl, ItemStory, itemOf, media, MediaUrls, message, reply, sticker, TimelineStory } from "./fixtures";
import { threadMediaEvents, WithThreadMedia } from "./threadMediaFixtures";
import { ThreadStartItemView } from "./ThreadStartItemView";

const meta = {
  title: "Timeline items/thread_start",
  component: ThreadStartItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof ThreadStartItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

const root = message("Where do we meet tomorrow?");
const repliesTo = (to: typeof root, n: number) =>
  Array.from({ length: n }, (_, i) => reply(to, `reply ${i + 1}`, { sender: i % 2 ? BOB : CAROL, origin_server_ts: at(1 + (i % 50)) }));

/** One reply: "1 reply". Opening needs the timeline (see `ThreadOpenNarrow`). */
export const OneReply: Story = { args: { item: itemOf("thread_start", [root, reply(root, "At the station", { sender: BOB, origin_server_ts: at(1) })]) } };

export const ManyReplies: Story = { args: { item: itemOf("thread_start", [root, ...repliesTo(root, 12)]) } };

/** A big thread: the count formatted as on the tail and in the panel (`ThreadPanel.replies`), never wrapped or cut. */
export const LotsOfReplies: Story = { args: { item: itemOf("thread_start", [root, ...repliesTo(root, 1204)]) } };

/** The root was edited: the edit is part of `thread_start`. */
export const EditedRoot: Story = { args: { item: itemOf("thread_start", [root, reply(root, "Same place as last time?", { sender: BOB }), edit(root, "Where do we meet on Friday?")]) } };

const LONG_NAME = "@maximilian.von.der.langen-namensliste:example.org";
const longRoot = message(
  `Before we decide, here is everything I found about the venues, the trains and the weather for the weekend. The station is the easiest for everyone, but the café next to it closes early on Fridays. The full timetable is at https://example.org/${"timetables-and-connections-".repeat(6)}weekend and the forecast says rain after four, so we should start early and bring umbrellas.`,
  { sender: LONG_NAME },
);

/** A long sender name (ellipsis) and a long body with an unbroken URL: the line from the avatar follows the body down. */
export const LongRoot: Story = { args: { item: itemOf("thread_start", [longRoot, ...repliesTo(longRoot, 3)]) } };

// A small timeline with a thread: the root with its hint, a message, and the tail below.
const lunch = message("Lunch today?", { origin_server_ts: at(0) });
const threadRoot = message("Where do we meet tomorrow?", { origin_server_ts: at(1) });
const timeline = [
  lunch,
  threadRoot,
  message("Running late, sorry", { sender: BOB, origin_server_ts: at(2) }),
  reply(threadRoot, "At the station, 9 o'clock?", { sender: BOB, origin_server_ts: at(3) }),
  reply(threadRoot, "Fine with me. I'll bring coffee for everyone.", { sender: CAROL, origin_server_ts: at(4) }),
  reply(threadRoot, "Bring an umbrella, it's going to rain", { sender: ALICE, origin_server_ts: at(5) }),
  message("Anyone seen my keys?", { sender: CAROL, origin_server_ts: at(6) }),
];
const openThread: Story["play"] = async ({ canvasElement }) => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  canvasElement.querySelector<HTMLButtonElement>(".thread-hint")?.click();
};

/** The hint and the tail's stack in one timeline (wide), closed: both open the same thread. */
export const InContext: Story = {
  args: OneReply.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={timeline} width={900} height={600} />,
};

/** Opened from the hint in a narrow widget: the thread as a drawer (the same panel the tail opens). */
export const ThreadOpenNarrow: Story = {
  args: OneReply.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={timeline} width={360} height={640} />,
  play: openThread,
};

/** Opened from the hint in a wide widget: the panel as a column, the hint (and the tail) marked open. */
export const ThreadOpenWide: Story = {
  args: OneReply.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={timeline} width={900} height={600} />,
  play: openThread,
};

// The tail right below its root (no other message in between): the hint and the stack meet.
const quick = message("Coffee?", { origin_server_ts: at(0) });
const adjacent = [quick, reply(quick, "Yes please", { sender: BOB, origin_server_ts: at(1) }), reply(quick, "Two sugars", { sender: CAROL, origin_server_ts: at(2) })];

/** The tail directly under its root (narrow): the hint and the stack one after the other. */
export const TailRightBelow: Story = {
  args: OneReply.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={adjacent} width={420} height={400} />,
};

// Media roots: the root shows its media like a media or gallery item, the hint below it.
const photo = { body: "IMG_2041.jpg", url: "mxc://example.org/photo", info: { mimetype: "image/jpeg", size: 421_888, w: 1600, h: 1067 } };
const imageRoot = media("m.image", photo);
const twoReplies = (to: typeof root) => [reply(to, "Beautiful!", { sender: BOB, origin_server_ts: at(1) }), reply(to, "Where is that?", { sender: CAROL, origin_server_ts: at(2) })];

/** An image root, not loaded (yet): its placeholder, no caption line; the line from the avatar runs past it into the hint. */
export const ImageRoot: Story = { args: { item: itemOf("thread_start", [imageRoot, ...twoReplies(imageRoot)]) } };

const captioned = media("m.image", { ...photo, filename: "IMG_2041.jpg", body: "The view from the hut this morning" });

/** An image root with a caption, loaded: the caption below the image, as in a media item. */
export const ImageRootLoaded: Story = {
  args: { item: itemOf("thread_start", [captioned, ...twoReplies(captioned)]) },
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/photo": imageUrl(1600, 1067, 200) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

const galleryRoot = gallery("FOSDEM photos", [
  { itemtype: "m.image", body: "fosdem-1.jpg", url: "mxc://example.org/fosdem1", info: { mimetype: "image/jpeg", w: 1600, h: 1200, size: 310_000 } },
  { itemtype: "m.image", body: "fosdem-2.jpg", url: "mxc://example.org/fosdem2", info: { mimetype: "image/jpeg", w: 1200, h: 1600, size: 320_000 } },
  { itemtype: "m.image", body: "fosdem-3.jpg", url: "mxc://example.org/fosdem3", info: { mimetype: "image/jpeg", w: 1600, h: 900, size: 290_000 } },
]);

/** A gallery root (MSC4274), loaded: its grid and caption as in a gallery item (without the folded item list). */
export const GalleryRoot: Story = {
  args: { item: itemOf("thread_start", [galleryRoot, ...twoReplies(galleryRoot)]) },
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/fosdem1": imageUrl(1600, 1200, 20), "mxc://example.org/fosdem2": imageUrl(1200, 1600, 300), "mxc://example.org/fosdem3": imageUrl(1600, 900, 100) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};

const fileRoot = media("m.file", { body: "agenda-2026-11-28.pdf", url: "mxc://example.org/agenda", info: { mimetype: "application/pdf", size: 182_000 } });

/** A file root: its card (not loaded: the download unavailable), then the hint. */
export const FileRoot: Story = { args: { item: itemOf("thread_start", [fileRoot, ...twoReplies(fileRoot)]) } };

const editedImage = media("m.image", { ...photo, filename: "IMG_2041.jpg", body: "Sunset" });
const editedImageEvents = [
  editedImage,
  ...twoReplies(editedImage),
  media("m.image", {
    body: "* The sunset",
    "m.new_content": { msgtype: "m.image", ...photo, filename: "IMG_2041.jpg", body: "The sunset at the lake" },
    "m.relates_to": { rel_type: "m.replace", event_id: editedImage.event_id },
  }),
];

/** An image root whose caption was edited: the new caption, "(edited)". */
export const EditedImageRoot: Story = { args: { item: itemOf("thread_start", editedImageEvents) } };

/** A photo with media replies in a narrow timeline, opened from the hint: the drawer shows every reply with its media. */
export const MediaThreadOpenNarrow: Story = {
  args: OneReply.args,
  parameters: { layout: "fullscreen" },
  render: () => (
    <WithThreadMedia>
      <TimelineStory events={threadMediaEvents} width={360} height={720} />
    </WithThreadMedia>
  ),
  play: openThread,
};

/** The same in a wide widget, closed: the root's image with the hint, the tail with the latest reply's thumbnail. */
export const MediaThreadInContext: Story = {
  args: OneReply.args,
  parameters: { layout: "fullscreen" },
  render: () => (
    <WithThreadMedia>
      <TimelineStory events={threadMediaEvents} width={900} height={720} />
    </WithThreadMedia>
  ),
};

const stickerRoot = sticker("Party parrot", "mxc://example.org/parrot", { w: 128, h: 128, mimetype: "image/png" });

/** A sticker with thread replies is a thread root too: the sticker, then the hint. */
export const StickerRoot: Story = {
  args: { item: itemOf("thread_start", [stickerRoot, ...twoReplies(stickerRoot)]) },
  render: ({ item }) => (
    <MediaUrls urls={{ "mxc://example.org/parrot": imageUrl(128, 128, 40) }}>
      <ItemStory item={item} />
    </MediaUrls>
  ),
};
