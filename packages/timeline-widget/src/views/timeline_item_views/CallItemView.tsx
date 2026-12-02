import "./CallItemView.css";

import { type FC, useId } from "react";

import type { CallItem } from "../../timeline/viewModel";
import { EventList } from "../EventList";
import { Avatar, displayName } from "./Avatar";
import { count, duration, time } from "./format";
import { useNow } from "./useNow";

/** Avatars shown before the rest collapses into "+N" (the chip takes the last slot). */
const MAX_AVATARS = 5;

/** A phone handset (Feather/Lucide "phone"), as in CallStartedItemView; `down` turns it into the hang up glyph. */
const PhoneIcon: FC<{ size: number; down?: boolean }> = ({ size, down }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path
      transform={down ? "rotate(135 12 12)" : undefined}
      d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
    />
  </svg>
);

/** `PT5M0S`: a duration for `<time dateTime>`. */
const isoDuration = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `PT${Math.floor(total / 3600)}H${Math.floor(total / 60) % 60}M${total % 60}S`;
};

const Time: FC<{ at: number }> = ({ at }) => {
  const date = new Date(at);
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {time(at)}
    </time>
  );
};

/**
 * The step area of the occupancy graph in a 100×100 box: x is the time from `start` to `end`, y the
 * users joined (the peak at a quarter below the top). Only a fill, no stroked edge: a line would
 * run through the text in front of it.
 */
export function occupancyArea(points: CallItem["occupancy"], start: number, end: number): string {
  if (points.length === 0) return "";
  const span = Math.max(end - start, 1);
  const peak = Math.max(1, ...points.map((p) => p.users));
  const x = (t: number) => round(Math.min(100, Math.max(0, ((t - start) / span) * 100)));
  const y = (users: number) => round(100 - (users / peak) * 75);
  let d = `M${x(points[0].t)},100 V${y(points[0].users)}`;
  for (const point of points.slice(1)) d += ` H${x(point.t)} V${y(point.users)}`;
  return `${d} H100 V100 Z`;
}
const round = (n: number) => Math.round(n * 100) / 100;

/** Who is in the call (or was): overlapping avatars, the rest as "+N". */
const People: FC<{ users: string[]; label: string }> = ({ users, label }) => {
  const shown = users.length > MAX_AVATARS ? users.slice(0, MAX_AVATARS - 1) : users;
  const rest = users.slice(shown.length);
  return (
    <ul className="participants" aria-label={label}>
      {shown.map((user) => (
        <li key={user} data-user-id={user}>
          <Avatar userId={user} />
          <span className="sr-only">{displayName(user)}</span>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="more" title={rest.map(displayName).join(", ")}>
          <span aria-hidden="true">+{rest.length}</span>
          <span className="sr-only">and {rest.length} more</span>
        </li>
      )}
    </ul>
  );
};

/**
 * A call, as a card: its state (live, or ended), its duration (counting up while it has no end, a
 * lower bound "≥" while its start is not loaded), when it ran, who is in it (everyone once it
 * ended) and how many, with the users joined over time as a graph behind it. While the call has
 * no end, a hang up button (`onHangup`; nothing happens without it). The member events fold out below.
 */
export const CallItemView: FC<{ item: CallItem; onHangup?: (item: CallItem) => void }> = ({ item, onHangup }) => {
  const stateId = useId();
  const open = item.ended_at === undefined;
  const loading = item.state === "loading";
  const now = useNow(open);
  const end = item.ended_at ?? Math.max(now, item.timestamp);
  const length = end - item.started_at;
  const graph = occupancyArea(item.occupancy, item.started_at, end);

  const users = open ? item.active_users : item.total_users;
  const devices = open ? item.active_devices : item.total_devices;
  return (
    <>
      <div className="call" role="group" aria-labelledby={stateId} data-state={item.state} data-open={open}>
        <svg className="occupancy" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path className="area" d={graph} />
        </svg>

        <p className="state" id={stateId}>
          {open ? <span className="live" aria-hidden="true" /> : <PhoneIcon size={12} />}
          {open ? "Ongoing call" : "Call ended"}
        </p>

        <p className="time">
          <time className="duration" dateTime={isoDuration(length)}>
            {loading ? `≥ ${duration(length)}` : duration(length)}
          </time>
          <span className="when">
            {loading ? (
              <span className="hint" title="The call began before the oldest loaded event">
                started before <Time at={item.started_at} />
              </span>
            ) : open ? (
              <>
                since <Time at={item.started_at} />
              </>
            ) : time(item.started_at) === time(item.ended_at!) ? (
              <>
                at <Time at={item.started_at} />
              </>
            ) : (
              <>
                <Time at={item.started_at} /> – <Time at={item.ended_at!} />
              </>
            )}
            {loading && !open && (
              <>
                {" · ended "}
                <Time at={item.ended_at!} />
              </>
            )}
          </span>
        </p>

        <div className="people">
          <People users={open ? item.active_participants : item.participants} label={open ? "In the call" : "Participants"} />
          <p className="counts">
            {open ? <span className="active">{users} in call</span> : <span className="total">{count(item.total_users, "participant")}</span>}
            {open && item.total_users > item.active_users && <span className="total">{item.total_users} joined</span>}
            {devices > users && <span className="devices">{count(devices, "device")}</span>}
          </p>
        </div>

        {open && (
          <button type="button" className="hangup" aria-label="Hang up" title="Hang up" onClick={() => onHangup?.(item)}>
            <PhoneIcon size={18} down />
          </button>
        )}
      </div>
      <EventList events={item.raw_events} />
    </>
  );
};
