import type { Meta, StoryObj } from "@storybook/react-vite";

import { buildTimeline } from "../../timeline/viewModel";
import { TimelineItemView } from "../TimelineItemView";
import { DateItemView } from "./DateItemView";
import { BOB, at, itemOf, message } from "./fixtures";

/** "Now" of the stories: Friday 27 November 2026, 14:00 local time. */
const NOW = at();
/** `n` days after `NOW`. */
const day = (n: number) => at(n * 24 * 60);

const meta = {
  title: "Timeline items/date",
  component: DateItemView,
  // The row markup of TimelineItemView, which cannot pass `now`: the labels stay fixed.
  render: (args) => (
    <ol className="timeline">
      <li className="item" data-kind="date">
        <DateItemView {...args} />
      </li>
    </ol>
  ),
  args: { now: NOW },
} satisfies Meta<typeof DateItemView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The day of "now". */
export const Today: Story = { args: { item: itemOf("date", [message("good morning")]) } };

/** The day before. */
export const Yesterday: Story = { args: { item: itemOf("date", [message("see you tomorrow", { origin_server_ts: day(-1) })]) } };

/** 2–6 days before: the weekday. */
export const ThisWeek: Story = { args: { item: itemOf("date", [message("standup notes", { origin_server_ts: day(-3) })]) } };

/** 7 days before: with day and month, since the weekday alone would read as this week. */
export const AWeekAgo: Story = { args: { item: itemOf("date", [message("kickoff", { origin_server_ts: day(-7) })]) } };

/** Older, the same year. */
export const Older: Story = { args: { item: itemOf("date", [message("old news", { origin_server_ts: day(-12) })]) } };

/** Another year: with the year (also the longest English label). */
export const OtherYear: Story = { args: { item: itemOf("date", [message("happy new year soon", { origin_server_ts: new Date(2025, 11, 31, 23, 30).getTime() })]) } };

/** 00:05 local time is still today: the day is a local day, not a UTC one. */
export const JustAfterMidnight: Story = { args: { item: itemOf("date", [message("still up", { origin_server_ts: new Date(2026, 10, 27, 0, 5).getTime() })]) } };

/** A day after "now" (a clock skewed sender): the absolute date, never "Tomorrow". */
export const Future: Story = { args: { item: itemOf("date", [message("from the future", { origin_server_ts: day(1) })]) } };

/** The reader's locale decides words and order: German, relative and absolute. */
export const German: Story = {
  args: { item: itemOf("date", [message("hallo", { origin_server_ts: day(-1) })]), locale: "de-DE" },
  render: (args) => (
    <ol className="timeline">
      {[args.item, itemOf("date", [message("frohes neues", { origin_server_ts: new Date(2025, 11, 31, 23, 30).getTime() })])].map((item) => (
        <li key={item.key} className="item" data-kind="date">
          <DateItemView {...args} item={item} />
        </li>
      ))}
    </ol>
  ),
};

/**
 * Two days in the list, as the widget shows them (real rows, the reader's clock). Both days are in
 * a past year, so both labels carry the year whatever the real date is.
 */
export const InContext: Story = {
  args: { item: itemOf("date", [message("x")]) },
  render: () => (
    <ol className="timeline">
      {buildTimeline([
        message("Wrapping up the year, anyone still around?", { origin_server_ts: new Date(2024, 11, 31, 23, 50).getTime() }),
        message("Yes! Almost midnight here.", { sender: BOB, origin_server_ts: new Date(2024, 11, 31, 23, 55).getTime() }),
        message("Happy new year!", { origin_server_ts: new Date(2025, 0, 1, 0, 10).getTime() }),
      ]).timelineItems.map((item) => (
        <TimelineItemView key={item.key} item={item} />
      ))}
    </ol>
  ),
};
