import type { Meta, StoryObj } from "@storybook/react-vite";

import { ALICE, at, BOB, CAROL, DAVE, edit, gallery, imageUrl, inThread, ItemStory, itemOf, media, MediaUrls, message, reply, sticker, TimelineStory } from "./fixtures";
import { mediaRoot, threadMediaEvents, WithThreadMedia } from "./threadMediaFixtures";
import { ThreadTailItemView } from "./ThreadTailItemView";

const meta = {
  title: "Timeline items/thread_tail",
  component: ThreadTailItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof ThreadTailItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

const root = message("Where do we meet tomorrow?");
const replies = [reply(root, "At the station", { sender: BOB, origin_server_ts: at(1) }), reply(root, "Fine with me", { sender: CAROL, origin_server_ts: at(2) })];

/** Two replies: the latest in front, one card behind it. Opening needs the timeline (see `PanelOpenNarrow`). */
export const Default: Story = { args: { item: itemOf("thread_tail", [root, ...replies]) } };

/** One reply: a single card, no stack. */
export const OneReply: Story = { args: { item: itemOf("thread_tail", [root, replies[0]]) } };

const senders = [ALICE, BOB, CAROL, DAVE];
const many = Array.from({ length: 9 }, (_, i) =>
  reply(root, i === 8 ? "Let's do it like this:\nmeet at the station at 9,\nthen walk to the lake together and have lunch there before the rain starts" : `Reply number ${i + 1}`, {
    sender: senders[i % senders.length],
    origin_server_ts: at(i + 1),
  }),
);

/** Nine replies from four people: two cards behind, the body clamped to two lines, "+1" after three avatars. */
export const ManyReplies: Story = { args: { item: itemOf("thread_tail", [root, ...many]) } };

/** The latest reply was edited: the front card shows the edit. */
export const EditedLatestReply: Story = {
  args: { item: itemOf("thread_tail", [root, ...replies, edit(replies[1], "Fine with me, see you at 9", { origin_server_ts: at(3) })]) },
};

/** A long name (ellipsis) and a body with a long word (wrapped, clamped). */
export const LongNameAndBody: Story = {
  args: {
    item: itemOf("thread_tail", [
      root,
      reply(root, `Here is the link: https://example.org/${"very-long-path-segment-".repeat(14)}end and some words after it`, { sender: DAVE, origin_server_ts: at(1) }),
    ]),
  },
};

/** Expanded: the raw events (debug), oldest first. */
export const ExpandedEvents: Story = {
  args: Default.args,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector("details")?.setAttribute("open", "");
  },
};

// A small timeline with a thread, to open the thread in the extra panel.
const threadRoot = message("Where do we meet tomorrow?", { origin_server_ts: at(1) });
const umbrella = reply(threadRoot, "Bring an umbrela", { sender: ALICE, origin_server_ts: at(5) });
const timeline = [
  message("Lunch today?", { origin_server_ts: at(0) }),
  threadRoot,
  message("Running late, sorry", { sender: BOB, origin_server_ts: at(2) }),
  reply(threadRoot, "At the station, 9 o'clock?", { sender: BOB, origin_server_ts: at(3) }),
  reply(threadRoot, "Fine with me. I'll bring coffee for everyone.", { sender: CAROL, origin_server_ts: at(4) }),
  umbrella,
  edit(umbrella, "Bring an umbrella, it's going to rain", { origin_server_ts: at(6) }),
  message("Anyone seen my keys?", { sender: CAROL, origin_server_ts: at(7) }),
];
const openThread: Story["play"] = async ({ canvasElement }) => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  canvasElement.querySelector<HTMLButtonElement>(".thread-tail-button")?.click();
};

/** The timeline in a narrow widget, the thread open: a drawer from the bottom, over a scrim. */
export const PanelOpenNarrow: Story = {
  args: Default.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={timeline} width={360} height={640} />,
  play: openThread,
};

/** The timeline in a wide widget, the thread open: a column right of the timeline. */
export const PanelOpenWide: Story = {
  args: Default.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={timeline} width={900} height={600} />,
  play: openThread,
};

/** The timeline in a wide widget, the thread closed: click the tail to see the cards fly into the panel. */
export const InTimeline: Story = {
  args: Default.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={timeline} width={900} height={600} />,
};

// Two threads whose tails are next to each other: the context lines tell them apart.
const lunch = message("Lunch today? I was thinking of the new place by the river, they have a terrace and the weather looks good until two.", {
  origin_server_ts: at(0),
});
const meet = message("Where do we meet tomorrow?", { sender: CAROL, origin_server_ts: at(1) });
const twoThreads = [
  lunch,
  meet,
  message("Running late, sorry", { sender: BOB, origin_server_ts: at(2) }),
  reply(lunch, "Yes! 12:30?", { sender: BOB, origin_server_ts: at(3) }),
  reply(meet, "At the station, 9 o'clock?", { sender: DAVE, origin_server_ts: at(4) }),
  reply(lunch, "Count me in", { sender: CAROL, origin_server_ts: at(5) }),
  reply(meet, "Fine with me", { sender: ALICE, origin_server_ts: at(6) }),
];

/** Two threads with their tails one after the other, closed (wide). */
export const TwoThreads: Story = {
  args: Default.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={twoThreads} width={900} height={600} />,
};

/** The thread with a long root open in a wide widget: the root is shown in full above the replies. */
export const LongRootOpen: Story = {
  args: Default.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={twoThreads} width={900} height={600} />,
  play: openThread,
};

// Media replies on the card: the caption (else "sent an image", else the file name) and a thumbnail at the card's end.
const sunset = { filename: "IMG_2077.jpg", body: "Sunset from the top", url: "mxc://example.org/sunset", info: { mimetype: "image/jpeg", size: 512_000, w: 1600, h: 1067 } };
const withUrls = (urls: Record<string, string>): Story["render"] =>
  function Render({ item }) {
    return (
      <MediaUrls urls={urls}>
        <ItemStory item={item} />
      </MediaUrls>
    );
  };

/** The latest reply is an image with a caption, loaded: the caption as text, the image as a thumbnail. */
export const ImageLatestReply: Story = {
  args: { item: itemOf("thread_tail", [root, replies[0], inThread(root, media("m.image", sunset, { sender: CAROL, origin_server_ts: at(3) }))]) },
  render: withUrls({ "mxc://example.org/sunset": imageUrl(1600, 1067, 10) }),
};

/** An image without caption, not loaded: "sent an image" (muted) and the image icon. */
export const ImageLatestReplyPlaceholder: Story = {
  args: { item: itemOf("thread_tail", [root, replies[0], inThread(root, media("m.image", { body: "IMG_2078.jpg", url: "mxc://example.org/x", info: { w: 800, h: 600 } }, { sender: CAROL, origin_server_ts: at(3) }))]) },
};

/** A file: its name as the text, the file icon. */
export const FileLatestReply: Story = {
  args: { item: itemOf("thread_tail", [root, replies[0], inThread(root, media("m.file", { body: "trail-map-hochalm-2026-final-version.pdf", url: "mxc://example.org/map", info: { mimetype: "application/pdf", size: 2_097_152 } }, { sender: DAVE, origin_server_ts: at(3) }))]) },
};

/** A gallery without caption, loaded: "sent 3 images", the first image with the number of items. */
export const GalleryLatestReply: Story = {
  args: {
    item: itemOf("thread_tail", [
      root,
      replies[0],
      inThread(
        root,
        gallery(
          "",
          [
            { itemtype: "m.image", body: "way-1.jpg", url: "mxc://example.org/way1", info: { w: 1600, h: 1200 } },
            { itemtype: "m.image", body: "way-2.jpg", url: "mxc://example.org/way2", info: { w: 1200, h: 1600 } },
            { itemtype: "m.image", body: "way-3.jpg", url: "mxc://example.org/way3", info: { w: 1600, h: 900 } },
          ],
          { sender: BOB, origin_server_ts: at(3) },
        ),
      ),
    ]),
  },
  render: withUrls({ "mxc://example.org/way1": imageUrl(1600, 1200, 20) }),
};

/** A video, its thumbnail loaded (never the video): "sent a video" and the thumbnail with a play mark. */
export const VideoLatestReply: Story = {
  args: {
    item: itemOf("thread_tail", [
      root,
      inThread(root, media("m.video", { body: "summit.mp4", url: "mxc://example.org/summit", info: { mimetype: "video/mp4", w: 1280, h: 720, duration: 42_000, thumbnail_url: "mxc://example.org/summit-thumb" } }, { sender: DAVE, origin_server_ts: at(3) })),
    ]),
  },
  render: withUrls({ "mxc://example.org/summit-thumb": imageUrl(1280, 720, 160) }),
};

/** A sticker: its description, the sticker itself (no frame). */
export const StickerLatestReply: Story = {
  args: { item: itemOf("thread_tail", [root, replies[0], inThread(root, sticker("Thumbs up", "mxc://example.org/thumbs", { w: 128, h: 128 }, { sender: CAROL, origin_server_ts: at(3) }))]) },
  render: withUrls({ "mxc://example.org/thumbs": imageUrl(128, 128, 40) }),
};

/** A thread with a photo root: the context line quotes the root's caption. Every kind of media among the replies. */
export const MediaThread: Story = {
  args: { item: itemOf("thread_tail", threadMediaEvents.filter((e) => e === mediaRoot || (e.content["m.relates_to"] as { event_id?: string } | undefined)?.event_id === mediaRoot.event_id)) },
  render: withUrls({ "mxc://example.org/sunset": imageUrl(1600, 1067, 10) }),
};

const mediaThread = (width: number, height: number): Story["render"] =>
  function Render() {
    return (
      <WithThreadMedia>
        <TimelineStory events={threadMediaEvents} width={width} height={height} />
      </WithThreadMedia>
    );
  };

/** The media thread open in a narrow widget (drawer): every reply with its media, smaller than in the timeline; the video and the voice message not loaded. */
export const MediaPanelOpenNarrow: Story = { args: Default.args, parameters: { layout: "fullscreen" }, render: mediaThread(360, 720), play: openThread };

/** The media thread open in a wide widget (split). */
export const MediaPanelOpenWide: Story = { args: Default.args, parameters: { layout: "fullscreen" }, render: mediaThread(900, 720), play: openThread };

/** The media thread open, nothing loaded: every media as its placeholder. */
export const MediaPanelPlaceholders: Story = {
  args: Default.args,
  parameters: { layout: "fullscreen" },
  render: () => <TimelineStory events={threadMediaEvents} width={360} height={720} />,
  play: openThread,
};
