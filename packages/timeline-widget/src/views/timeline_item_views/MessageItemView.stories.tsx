import type { Meta, StoryObj } from "@storybook/react-vite";

import { ALICE, at, BOB, CAROL, edit, event, ItemsStory, ItemStory, itemOf, message } from "./fixtures";
import { Message } from "./Message";
import { MessageItemView } from "./MessageItemView";

const meta = {
  title: "Timeline items/message",
  component: MessageItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof MessageItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = { args: { item: itemOf("message", [message("Is the timeline widget up?", { sender: BOB })]) } };

/** Two edits collapsed into the message: the latest one is shown, `raw_events` has all three. */
export const Edited: Story = {
  args: {
    item: (() => {
      const original = message("helo");
      return itemOf("message", [original, edit(original, "hello", { origin_server_ts: at(1) }), edit(original, "hello!", { origin_server_ts: at(2) })]);
    })(),
  },
};

const longBody = "A long message that does not fit on one line of a narrow widget, to see how the row wraps its text. ".repeat(3).trim();

export const LongBody: Story = { args: { item: itemOf("message", [message(longBody)]) } };

/** Line breaks (and the empty line) are kept. */
export const MultiLine: Story = { args: { item: itemOf("message", [message("Agenda:\n- timeline items\n- thread panel\n\n- call tile", { sender: CAROL })]) } };

/** An unbroken URL wraps anywhere instead of scrolling the row. */
export const LongUrl: Story = { args: { item: itemOf("message", [message(`logs: https://example.org/${"a1b2c3".repeat(30)} — see there`)]) } };

/** A bridged user's long localpart: one line with an ellipsis, the full user id in the title. */
export const LongName: Story = { args: { item: itemOf("message", [message("hi", { sender: "@_discord_123456789012345678_a_very_long_bridged_name:example.org" })]) } };

/** `m.emote` ("/me waves"): the sender's name starts the italic body. */
export const Emote: Story = { args: { item: itemOf("message", [event({ content: { msgtype: "m.emote", body: "waves" } })]) } };

/** `m.notice` (bots): a muted body. */
export const Notice: Story = { args: { item: itemOf("message", [event({ sender: "@bot:example.org", content: { msgtype: "m.notice", body: "Build #42 passed" } })]) } };

/** `m.location`: a chip with the type before the body (media msgtypes are `media` items; in threads they get the chip too). */
export const Location: Story = {
  args: { item: itemOf("message", [event({ sender: BOB, content: { msgtype: "m.location", body: "Brandenburger Tor", geo_uri: "geo:52.5163,13.3777" } })]) },
};

export const EmptyBody: Story = { args: { item: itemOf("message", [message("")]) } };

/** `variant="compact"`, as the thread tail shows its latest reply. */
export const Compact: Story = {
  args: Plain.args,
  render: ({ item }) => (
    <ol className="timeline">
      <li className="item">
        <Message message={item} variant="compact" />
      </li>
    </ol>
  ),
};

/** `variant="compact"` with `maxLines={2}`, as in the thread tail's stacked preview. */
export const CompactClamped: Story = {
  args: { item: itemOf("message", [message(`${longBody}\n\nAnd a second paragraph.`, { sender: CAROL, origin_server_ts: at(3) })]) },
  render: ({ item }) => (
    <ol className="timeline">
      <li className="item">
        <Message message={item} variant="compact" maxLines={2} />
      </li>
    </ol>
  ),
};

/** Four messages of three senders, to judge the rhythm of the list. */
export const Conversation: Story = {
  args: Plain.args,
  render: () => (
    <ItemsStory
      events={[
        message("Morning! Did the timeline widget build go through?", { sender: ALICE, origin_server_ts: at(0) }),
        message("Yes, all green.", { sender: BOB, origin_server_ts: at(1) }),
        message("I pushed the new message tile on top of it,\nhave a look when you can.", { sender: BOB, origin_server_ts: at(2) }),
        message("Looks good on my phone 👍", { sender: CAROL, origin_server_ts: at(3) }),
      ]}
    />
  ),
};
