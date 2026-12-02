import type { Meta, StoryObj } from "@storybook/react-vite";

import { buildTimeline } from "../../timeline/viewModel";
import { TimelineItemView } from "../TimelineItemView";
import { CallStartedItemView } from "./CallStartedItemView";
import { at, BOB, CAROL, event, ItemStory, itemOf, member, message } from "./fixtures";

const meta = {
  title: "Timeline items/call_started",
  component: CallStartedItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof CallStartedItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { item: itemOf("call_started", [member("b1", "join", { sender: BOB })]) } };

/** A member event without slot and application (stable type, only the member id). */
export const WithoutSlot: Story = {
  args: { item: itemOf("call_started", [event({ type: "m.rtc.member", content: { member: { id: "x", membership: "join" }, sticky_key: "x" } })]) },
};

/** A session of another MatrixRTC application than `m.call`: "started a session"; its slot names the application, so the detail is the slot alone. */
export const OtherApplication: Story = {
  args: {
    item: itemOf("call_started", [
      event({
        type: "org.matrix.msc4143.rtc.member",
        sender: CAROL,
        content: { slot_id: "org.example.whiteboard#main", member: { id: "w1", membership: "join" }, application: { type: "org.example.whiteboard" }, sticky_key: "w1" },
      }),
    ]),
  },
};

/** A slot that does not name the application: the detail is `application · slot`. */
export const SlotWithoutApplication: Story = {
  args: {
    item: itemOf("call_started", [
      event({
        type: "org.matrix.msc4143.rtc.member",
        sender: BOB,
        content: { slot_id: "standup", member: { id: "s1", membership: "join" }, application: { type: "org.example.meet" }, sticky_key: "s1" },
      }),
    ]),
  },
};

/** A long localpart and a long slot: the slot truncates first, then goes whole, then the name truncates (both in full in their title). */
export const LongNames: Story = {
  args: {
    item: itemOf("call_started", [
      event({
        type: "org.matrix.msc4143.rtc.member",
        sender: "@a-really-long-localpart-for-a-person-with-a-long-name:example.org",
        content: { slot_id: "m.call#a-very-long-slot-identifier-that-keeps-going", member: { id: "l1", membership: "join" }, application: { type: "m.call" }, sticky_key: "l1" },
      }),
    ]),
  },
};

const timeline = [
  member("a", "join", { origin_server_ts: at(0) }),
  message("joining in a sec", { sender: BOB, origin_server_ts: at(1) }),
  member("b", "join", { sender: BOB, origin_server_ts: at(2) }),
  member("a", "leave", { origin_server_ts: at(20) }),
  member("b", "leave", { sender: BOB, origin_server_ts: at(22) }),
];

/** The row in the list, with a message and the call's tile below: does it pair with them? */
export const InTimeline: Story = {
  args: { item: itemOf("call_started", timeline) },
  render: () => (
    <ol className="timeline">
      {buildTimeline(timeline).timelineItems.map((item) => (
        <TimelineItemView key={item.key} item={item} />
      ))}
    </ol>
  ),
};
