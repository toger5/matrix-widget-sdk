import type { Meta, StoryObj } from "@storybook/react-vite";

import { at, BOB, event, ItemsStory, ItemStory, itemOf, message, reply } from "./fixtures";
import { RawItemView } from "./RawItemView";

const meta = {
  title: "Timeline items/raw",
  component: RawItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof RawItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** An event type the view model has no kind for. */
export const UnknownType: Story = { args: { item: itemOf("raw", [event({ type: "org.example.ping", content: { seq: 1 } })]) } };

/** A message without a body (redacted): no `message` item. */
export const MessageWithoutBody: Story = { args: { item: itemOf("raw", [event({ content: {} })]) } };

const hello = message("hello");
const reaction = event({ type: "m.reaction", sender: BOB, origin_server_ts: at(1), content: { "m.relates_to": { rel_type: "m.annotation", event_id: hello.event_id, key: "👍" } } });

/** A reaction: no kind yet (the widget does not request `m.reaction`, so it only appears here). */
export const Reaction: Story = { args: { item: itemOf("raw", [hello, reaction]) } };

/** A type and a sender too long for the line: both are cut, the full text is in their titles. */
export const LongTypeAndSender: Story = {
  args: {
    item: itemOf("raw", [
      event({ type: "org.example.some.very.long.namespaced.event.type.that.does.not.fit.v2", sender: "@a-very-long-localpart-for-a-test-user:example.org", content: { seq: 2 } }),
    ]),
  },
};

const poll = event({ type: "org.example.poll", content: { question: "Lunch?" } });

/** A root that is no message, with thread replies: `+2` on the line, all three events in the JSON. */
export const WithRelatedEvents: Story = {
  args: { item: itemOf("raw", [poll, reply(poll, "pizza", { sender: BOB, origin_server_ts: at(2) }), reply(poll, "sushi", { origin_server_ts: at(3) })]) },
};

/** Opened: the event's JSON. */
export const Expanded: Story = {
  args: UnknownType.args,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector("details")?.setAttribute("open", "");
  },
};

/** Between messages: how quiet raw items are next to what people wrote. */
export const InContext: Story = {
  args: UnknownType.args,
  render: () => (
    <ItemsStory
      events={[
        hello,
        reaction,
        event({ type: "org.example.ping", origin_server_ts: at(2), content: { seq: 1 } }),
        message("see you", { sender: BOB, origin_server_ts: at(3) }),
      ]}
    />
  ),
};
