/** Room events as `read_timeline` and `forward_event` deliver them: the client-server API's client format. */

export interface MatrixEvent {
  event_id: string;
  type: string;
  sender: string;
  origin_server_ts: number;
  content: Record<string, unknown>;
  state_key?: string;
  unsigned?: Record<string, unknown>;
}

/** `content["m.relates_to"]` of an event, if it names a relation type and a target event. */
export function relation(event: MatrixEvent): { rel_type: string; event_id: string } | undefined {
  const relatesTo = event.content["m.relates_to"];
  if (typeof relatesTo !== "object" || relatesTo === null) return undefined;
  const { rel_type, event_id } = relatesTo as Record<string, unknown>;
  return typeof rel_type === "string" && typeof event_id === "string" ? { rel_type, event_id } : undefined;
}

/** Whether a value is a room event in client format (a forwarded event of any kind can arrive). */
export function isMatrixEvent(value: unknown): value is MatrixEvent {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.event_id === "string" &&
    typeof e.type === "string" &&
    typeof e.sender === "string" &&
    typeof e.origin_server_ts === "number" &&
    typeof e.content === "object" &&
    e.content !== null
  );
}
