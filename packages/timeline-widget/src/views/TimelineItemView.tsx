import { type FC, useEffect, useState } from "react";

import { eventIdOf, type TimelineItem } from "../timeline/viewModel";
import { copyText } from "./copy";
import { ITEM_VIEWS } from "./timeline_item_views";

/**
 * A row of the timeline: the item's view (`ITEM_VIEWS`), and a debug badge (shown while the row is
 * hovered or focused) with its kind, the number of events it was built from and the id of the event
 * it stands for (`eventIdOf`). Clicking the kind copies that id. The badge is a mouse-only debug
 * aid: hidden from screen readers and out of the tab order, so it adds no stop per row.
 */
export const TimelineItemView: FC<{ item: TimelineItem }> = ({ item }) => {
  const View = ITEM_VIEWS[item.kind] as FC<{ item: TimelineItem }>;
  const eventId = eventIdOf(item);
  return (
    <li className="item" data-kind={item.kind}>
      <View item={item} />
      <span className="debug" aria-hidden="true">
        {eventId ? <CopyKind kind={item.kind} eventId={eventId} /> : <span className="kind">{item.kind}</span>}{" "}
        <span className="raw-count" title="raw events">
          [{item.raw_events.length}]
        </span>
        {eventId && (
          <>
            {" "}
            <span className="event-id" title={eventId}>
              {eventId}
            </span>
          </>
        )}
      </span>
    </li>
  );
};

/** The kind as a button that copies the event id; says "copied" for a moment. */
const CopyKind: FC<{ kind: string; eventId: string }> = ({ kind, eventId }) => {
  const [copied, setCopied] = useState<boolean | undefined>();
  useEffect(() => {
    if (copied === undefined) return;
    const timer = setTimeout(() => setCopied(undefined), 1200);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className="kind" tabIndex={-1} title={`Copy event id ${eventId}`} data-copied={copied} onClick={async () => setCopied(await copyText(eventId))}>
      {copied === undefined ? kind : copied ? "copied" : "copy failed"}
    </button>
  );
};
