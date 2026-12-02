/**
 * The capabilities the widget requests (MSC4412 "Capability format"; the timeline actions have no
 * MSC number yet: `spec/patch/new/timeline-reading.md`). Events of other types are not read, so
 * they never reach the view model; add their type here to see them (as `raw` items until the view
 * model knows them).
 */
const NAMESPACE = "org.matrix.mscXXXX";

/** Event types the timeline reads and receives live: messages (all msgtypes), stickers and MatrixRTC members (MSC4143, stable and unstable). */
const EVENT_TYPES = ["m.room.message", "m.sticker", "m.rtc.member", "org.matrix.msc4143.rtc.member"];

/** State event types the timeline reads and receives live: the legacy MatrixRTC members (`org.matrix.msc3401.call.member`, a state event per device). */
const STATE_EVENT_TYPES = ["org.matrix.msc3401.call.member"];

export const CAPABILITIES = [
  ...[...EVENT_TYPES, ...STATE_EVENT_TYPES].map((type) => `widget:${NAMESPACE}.read_timeline:${type}`),
  ...EVENT_TYPES.map((type) => `host:${NAMESPACE}.forward_event.timeline:${type}`),
  ...STATE_EVENT_TYPES.map((type) => `host:${NAMESPACE}.forward_event.state:${type}`),
  `widget:${NAMESPACE}.paginate_timeline`,
  `host:${NAMESPACE}.notify_timeline_update`,
  // the files of media, galleries and stickers (MSC4039; src/timeline/mediaDownloads.ts)
  "widget:org.matrix.msc4039.download_file",
];
