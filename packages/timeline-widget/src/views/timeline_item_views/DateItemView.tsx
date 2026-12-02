import { type FC, useEffect, useState } from "react";

import type { DateItem } from "../../timeline/viewModel";
import "./DateItemView.css";

const DAY_MS = 86_400_000;

/**
 * The label of a day separator in the reader's locale, relative to `now`: "Today", "Yesterday",
 * the weekday for the 2–6 days before, weekday, day and month for older days of the same year,
 * and with the year for other years. A day after `now` (clock skew) gets the absolute date, never
 * "Tomorrow".
 * `full` is the whole date, for the tooltip. `spoken` is what screen readers get: the whole date,
 * after the word for "Today" / "Yesterday" ("Yesterday, Thursday, 26 November 2026").
 * `date` is a local day, `YYYY-MM-DD`; anything else is returned as it is.
 */
export function dayLabel(date: string, now: number, locale?: string): { label: string; full: string; spoken: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return { label: date, full: date, spoken: date };
  const [y, m, d] = match.slice(1).map(Number);
  // A local date (`new Date("YYYY-MM-DD")` would be UTC midnight, the day before west of UTC).
  const day = new Date(y, m - 1, d);
  if (day.getFullYear() !== y || day.getMonth() !== m - 1 || day.getDate() !== d) return { label: date, full: date, spoken: date };

  const today = new Date(now);
  // Calendar days between the two, independent of DST.
  const diff = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / DAY_MS);
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options).format(day);
  const full = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

  if (diff === 0 || diff === -1) {
    const word = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(diff, "day");
    const label = word.charAt(0).toLocaleUpperCase(locale) + word.slice(1);
    return { label, full, spoken: `${label}, ${full}` };
  }
  const label =
    diff >= -6 && diff <= -2
      ? format({ weekday: "long" })
      : y === today.getFullYear()
        ? format({ weekday: "long", day: "numeric", month: "long" })
        : full;
  return { label, full, spoken: full };
}

/**
 * The start of the current local day; it changes at midnight, so "Today" becomes "Yesterday".
 * A timer to the next midnight covers a widget that stays visible; timers stand still while the
 * machine sleeps and are throttled in background frames, so the day is also re-read whenever the
 * page becomes visible again or gets focus.
 */
function useToday(): number {
  const [today, setToday] = useState(startOfDay);
  useEffect(() => {
    // Same number → React skips the render.
    const refresh = () => setToday(startOfDay());
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const next = new Date(today);
    next.setDate(next.getDate() + 1);
    const timer = setTimeout(refresh, next.getTime() - Date.now() + 1000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", refresh);
    };
  }, [today]);
  return today;
}

function startOfDay(): number {
  return new Date().setHours(0, 0, 0, 0);
}

/**
 * The separator before the first item of a day: the day's label between two hairlines, a heading
 * so screen readers can jump from day to day. Screen readers get the whole date in place of a short
 * label ("Yesterday", "Tuesday"); mouse users get it as the tooltip. `now` (default: the current day, updated at
 * midnight) and `locale` (default: the reader's) are for the stories.
 */
export const DateItemView: FC<{ item: DateItem; now?: number; locale?: string }> = ({ item, now, locale }) => {
  const today = useToday();
  const { label, full, spoken } = dayLabel(item.date, now ?? today, locale);
  return (
    <h2 className="date">
      <time dateTime={item.date} title={full}>
        {label === spoken ? (
          label
        ) : (
          // The tooltip is for the mouse only: screen readers read the whole date instead of the label.
          <>
            <span aria-hidden="true">{label}</span>
            <span className="date-spoken">{spoken}</span>
          </>
        )}
      </time>
    </h2>
  );
};
