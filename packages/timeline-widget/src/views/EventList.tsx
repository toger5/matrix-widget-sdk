/**
 * The expanded view of a grouped item (thread tail, call): every event it was built from, one per
 * line, folded by default (`<details>`).
 */
import type { FC } from "react";

import { membershipOf } from "../timeline/calls";
import { type MatrixEvent, relation } from "../timeline/events";

const time = (timestamp: number) => new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** A few words about what an event says. */
export function eventSummary(event: MatrixEvent): string {
  const membership = membershipOf(event);
  if (membership) {
    return `${membership.join ? "join" : "leave"} · member ${membership.id}`;
  }
  const rel = relation(event);
  const newContent = event.content["m.new_content"] as { body?: unknown } | undefined;
  if (rel?.rel_type === "m.replace" && typeof newContent?.body === "string") return `edit of ${rel.event_id}: ${newContent.body}`;
  if (typeof event.content.body === "string") return rel?.rel_type === "m.thread" ? `reply: ${event.content.body}` : event.content.body;
  return "";
}

export const EventList: FC<{ events: MatrixEvent[] }> = ({ events }) => (
  <details className="events">
    <summary>
      {events.length} {events.length === 1 ? "event" : "events"}
    </summary>
    <ol>
      {events.map((event) => (
        <li key={event.event_id} className="event" data-event-id={event.event_id}>
          <span className="time">{time(event.origin_server_ts)}</span> <span className="sender">{event.sender}</span> <span className="type">{event.type}</span>{" "}
          <span className="summary">{eventSummary(event)}</span>
        </li>
      ))}
    </ol>
  </details>
);
