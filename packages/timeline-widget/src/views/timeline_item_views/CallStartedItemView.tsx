import "./CallStartedItemView.css";

import { type FC, Fragment } from "react";

import type { CallStartedItem } from "../../timeline/viewModel";
import { Avatar, displayName } from "./Avatar";
import { time } from "./format";

/** A phone handset (Feather/Lucide "phone"), the icon of every call view. */
const CallIcon: FC = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

/** A call (`m.call`, or no application named) or a session of another application. */
const verb = (application: string | undefined) => (application === undefined || application === "m.call" ? "started a call" : "started a session");

/**
 * The slot (it tells concurrent calls apart), led by the application only when the slot does not
 * already name it: `m.call#ROOM` for an `m.call` slot, `org.x · ROOM` otherwise; `[]` when the
 * event names neither.
 */
const detail = ({ application, slot_id }: CallStartedItem): string[] => {
  if (slot_id && (!application || slot_id.startsWith(`${application}#`))) return [slot_id];
  return [application, slot_id || undefined].filter((part): part is string => !!part);
};

const detailTitle = ({ application, slot_id }: CallStartedItem) =>
  [application && `Application ${application}`, slot_id && `slot ${slot_id}`].filter(Boolean).join(", ");

/**
 * Where a call began: one quiet line, "🕽 (b) bob started a call · 14:00 · m.call#ROOM".
 * The slot is faint detail (it tells concurrent calls apart) and is left out whole when the row
 * has no room for it; the `call` tile further down shows who is in it and for how long.
 */
export const CallStartedItemView: FC<{ item: CallStartedItem }> = ({ item }) => {
  const parts = detail(item);
  const date = new Date(item.timestamp);
  return (
    <div className="call-started">
      <span className="line">
        <span className="gutter">
          <CallIcon />
        </span>
        <Avatar userId={item.sender} size="s" />
        <span className="sender" title={item.sender} dir="auto">
          {displayName(item.sender)}
        </span>
        <span className="verb">{verb(item.application)}</span>
        <span className="sep" aria-hidden="true">
          ·
        </span>
        <time className="time" dateTime={date.toISOString()} title={date.toLocaleString([], { dateStyle: "full", timeStyle: "short" })}>
          {time(item.timestamp)}
        </time>
      </span>
      {parts.length > 0 && (
        <span className="detail" title={detailTitle(item)}>
          {parts.map((part, i) => (
            <Fragment key={part}>
              {i > 0 && (
                <span className="sep" aria-hidden="true">
                  ·
                </span>
              )}
              {part}
            </Fragment>
          ))}
        </span>
      )}
    </div>
  );
};
