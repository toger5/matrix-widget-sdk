import type { Meta, StoryObj } from "@storybook/react-vite";

import type { MatrixEvent } from "../../timeline/events";
import { CallItemView } from "./CallItemView";
import { ago, ALICE, at, BOB, CAROL, ItemsStory, ItemStory, itemOf, LONG, member, message, user } from "./fixtures";

const meta = {
  title: "Timeline items/call",
  component: CallItemView,
  render: ({ item }) => <ItemStory item={item} />,
} satisfies Meta<typeof CallItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A join of `who` at `t` and its leave at `until` (when given), member id = the user's name. */
const stay = (who: string, t: number, until?: number): MatrixEvent[] => {
  const id = who.slice(1, who.indexOf(":"));
  return [member(id, "join", { sender: who, origin_server_ts: t }), ...(until === undefined ? [] : [member(id, "leave", { sender: who, origin_server_ts: until })])];
};

/** Every join has its leave: everyone, the final duration and when it ran; the graph 1 → 2 → 1 → 0. */
export const Finished: Story = {
  args: {
    item: itemOf("call", [
      member("a", "join", { sender: ALICE, origin_server_ts: at(0) }),
      member("b", "join", { sender: BOB, origin_server_ts: at(3) }),
      member("a", "leave", { sender: ALICE, origin_server_ts: at(20) }),
      member("b", "leave", { sender: BOB, origin_server_ts: at(42) }),
    ]),
  },
};

/** Members are still joined (the call started 5 minutes before the story loaded): live, only who is in it now, a hang up button; the duration counts up and the graph grows. */
export const Ongoing: Story = {
  args: {
    item: (() => {
      const start = ago(5);
      return itemOf("call", [
        member("a", "join", { sender: ALICE, origin_server_ts: start }),
        member("b", "join", { sender: BOB, origin_server_ts: start + 60_000 }),
        member("c", "join", { sender: CAROL, origin_server_ts: start + 90_000 }),
        member("a", "leave", { sender: ALICE, origin_server_ts: start + 120_000 }),
      ]);
    })(),
  },
};

/** A member left whose join is not loaded: the call started earlier; the duration is a lower bound, the graph fades in. */
export const Loading: Story = {
  args: {
    item: itemOf("call", [member("b", "join", { sender: BOB, origin_server_ts: at(5) }), member("a", "leave", { sender: ALICE, origin_server_ts: at(10) }), member("b", "leave", { sender: BOB, origin_server_ts: at(30) })]),
  },
};

/** Loading and still going on: both ends open. Live with a hang up button, a lower bound that counts up. */
export const LoadingOngoing: Story = {
  args: {
    item: itemOf("call", [member("b", "join", { sender: BOB, origin_server_ts: ago(6) }), member("a", "leave", { sender: ALICE, origin_server_ts: ago(4) })]),
  },
};

/** One user on two devices (named by `member.device_id`), one of which rejoined with a new member id: 1 participant, 2 devices. */
export const TwoDevices: Story = {
  args: {
    item: itemOf("call", [
      member("m1", "join", { device: "PHONE", origin_server_ts: at(0) }),
      member("m2", "join", { device: "LAPTOP", origin_server_ts: at(1) }),
      member("m1", "leave", { device: "PHONE", origin_server_ts: at(2) }),
      member("m3", "join", { device: "PHONE", origin_server_ts: at(3) }),
      member("m2", "leave", { device: "LAPTOP", origin_server_ts: at(8) }),
      member("m3", "leave", { device: "PHONE", origin_server_ts: at(9) }),
    ]),
  },
};

const NINE = [ALICE, BOB, CAROL, LONG, ...["dave", "erin", "frank", "grace", "heidi"].map(user)];

/** Nine users joined a minute apart, two of them left: four avatars and "+3", a staircase graph. */
export const ManyParticipants: Story = {
  args: {
    item: itemOf(
      "call",
      NINE.flatMap((who, i) => stay(who, ago(20 - i), who === BOB ? ago(8) : who === CAROL ? ago(5) : undefined)),
    ),
  },
};

/** A long call that ended: 12 users over 1:23:45 in waves, h:mm:ss, everyone with "+N", a busy graph. */
export const LongCall: Story = {
  args: {
    item: (() => {
      const names = [ALICE, BOB, CAROL, LONG, ...["dave", "erin", "frank", "grace", "heidi", "ivan", "judy", "mallory"].map(user)];
      const m = 60_000;
      // [join, leave] in minutes from the start; alice from the start to the end (1:23:45)
      const spans = [
        [0, 83.75],
        [1, 30],
        [2, 12],
        [5, 41],
        [14, 22],
        [25, 60],
        [26, 58],
        [33, 47],
        [44, 79],
        [52, 64],
        [61, 70],
        [72, 80],
      ];
      return itemOf(
        "call",
        names.flatMap((who, i) => stay(who, at(0) + spans[i][0] * m, at(0) + spans[i][1] * m)),
      );
    })(),
  },
};

/** One person for 40 seconds: "0:40", one avatar, a flat block of a graph. */
export const ShortSolo: Story = {
  args: {
    item: itemOf("call", stay(ALICE, at(0), at(0) + 40_000)),
  },
};

/** Expanded: every member event of the call, small and faint under the card. */
export const Expanded: Story = {
  args: Finished.args,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector("details")?.setAttribute("open", "");
  },
};

/** The card among messages, under its `call_started` line. */
export const InTimeline: Story = {
  args: Finished.args,
  render: () => (
    <ItemsStory
      events={[
        message("call?", { sender: BOB, origin_server_ts: at(0) - 60_000 }),
        member("a", "join", { sender: ALICE, origin_server_ts: at(0) }),
        member("b", "join", { sender: BOB, origin_server_ts: at(3) }),
        message("thanks, that helped", { sender: BOB, origin_server_ts: at(20) }),
        member("a", "leave", { sender: ALICE, origin_server_ts: at(20) }),
        member("b", "leave", { sender: BOB, origin_server_ts: at(42) }),
        message("talk tomorrow", { sender: ALICE, origin_server_ts: at(43) }),
      ]}
    />
  ),
};
