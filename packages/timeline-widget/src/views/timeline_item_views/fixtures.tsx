/**
 * Items for the stories, made from events by the real view model (`buildTimeline`), so a story
 * shows what the widget shows for those events. `ItemStory` draws an item as a row of the list.
 */
import type { FC, ReactNode } from "react";

import type { MatrixEvent } from "../../timeline/events";
import { buildTimeline, type TimelineItem, type TimelineItemKind } from "../../timeline/viewModel";
import { TimelineItemView } from "../TimelineItemView";
import { MediaUrlContext } from "./MediaUrlContext";

/** 27 November 2026, 14:00 local time, plus `minutes`. */
export const at = (minutes = 0) => new Date(2026, 10, 27, 14, minutes).getTime();

export const ALICE = "@alice:example.org";
export const BOB = "@bob:example.org";
export const CAROL = "@carol:example.org";

let counter = 0;
export const event = (fields: Partial<MatrixEvent> & { content: Record<string, unknown> }): MatrixEvent => ({
  event_id: `$story${++counter}`,
  type: "m.room.message",
  sender: ALICE,
  origin_server_ts: at(),
  ...fields,
});

export const message = (body: string, fields: Partial<MatrixEvent> = {}) => event({ ...fields, content: { msgtype: "m.text", body } });

export const edit = (target: MatrixEvent, body: string, fields: Partial<MatrixEvent> = {}) =>
  event({
    sender: target.sender,
    ...fields,
    content: { msgtype: "m.text", body: `* ${body}`, "m.new_content": { msgtype: "m.text", body }, "m.relates_to": { rel_type: "m.replace", event_id: target.event_id } },
  });

export const reply = (root: MatrixEvent, body: string, fields: Partial<MatrixEvent> = {}) =>
  event({ ...fields, content: { msgtype: "m.text", body, "m.relates_to": { rel_type: "m.thread", event_id: root.event_id } } });

/** A media message (`m.image`, `m.video`, `m.audio`, `m.file`) with this content besides `msgtype`. */
export const media = (msgtype: string, content: Record<string, unknown>, fields: Partial<MatrixEvent> = {}) => event({ ...fields, content: { msgtype, ...content } });

/** An MSC4274 gallery; `itemtypes` are media contents with `itemtype`. */
export const gallery = (caption: string, itemtypes: Record<string, unknown>[], fields: Partial<MatrixEvent> & { msgtype?: string } = {}) => {
  const { msgtype = "m.gallery", ...rest } = fields;
  return event({ ...rest, content: { msgtype, body: caption, itemtypes } });
};

export const sticker = (body: string, url: string, info: Record<string, unknown> = {}, fields: Partial<MatrixEvent> = {}) => event({ type: "m.sticker", ...fields, content: { body, url, info } });

/** An MSC4143 member event; `device` adds `member.device_id`. */
export const member = (id: string, membership: "join" | "leave", fields: Partial<MatrixEvent> & { device?: string } = {}) => {
  const { device, ...rest } = fields;
  return event({
    type: "org.matrix.msc4143.rtc.member",
    ...rest,
    content: {
      slot_id: "m.call#ROOM",
      member: { id, membership, ...(device && { device_id: device }) },
      ...(membership === "join" && { application: { type: "m.call" } }),
      sticky_key: id,
    },
  });
};

/** The first item of `kind` the view model makes of `events`. */
export function itemOf<K extends TimelineItemKind>(kind: K, events: MatrixEvent[]): Extract<TimelineItem, { kind: K }> {
  const item = buildTimeline(events).timelineItems.find((i) => i.kind === kind);
  if (!item) throw new Error(`the events make no ${kind} item`);
  return item as Extract<TimelineItem, { kind: K }>;
}

/** An item as a row of the timeline list. */
export const ItemStory: FC<{ item: TimelineItem }> = ({ item }) => (
  <ol className="timeline">
    <TimelineItemView item={item} />
  </ol>
);

/** Every item (but dates) the view model makes of `events`, as rows of the list: an item in context. */
export const ItemsStory: FC<{ events: MatrixEvent[] }> = ({ events }) => (
  <ol className="timeline">
    {buildTimeline(events)
      .timelineItems.filter((item) => item.kind !== "date")
      .map((item) => (
        <TimelineItemView key={item.key} item={item} />
      ))}
  </ol>
);

/** `@name:example.org`. */
export const user = (name: string) => `@${name}:example.org`;

/** `minutes` before the story loaded: for items that go on now (an ongoing call counts up from there). */
export const ago = (minutes: number) => Date.now() - minutes * 60_000;

/** A user whose name does not fit anywhere. */
export const LONG = user("a-very-long-localpart-for-testing-overflow");

/**
 * An image as an SVG `data:` URL, `w`×`h`: a sky gradient in `hue` with a soft sun and a horizon,
 * for stories that show loaded media (no network).
 */
export const imageUrl = (w: number, h: number, hue: number) => {
  const r = Math.min(w, h);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue + 200} 60% 45%)"/><stop offset="0.65" stop-color="hsl(${hue} 85% 68%)"/></linearGradient>
<radialGradient id="sun"><stop offset="0" stop-color="hsl(${hue + 20} 100% 92%)"/><stop offset="0.45" stop-color="hsl(${hue + 20} 100% 80%)"/><stop offset="1" stop-color="hsl(${hue + 20} 100% 80%)" stop-opacity="0"/></radialGradient></defs>
<rect width="${w}" height="${h}" fill="url(#sky)"/><circle cx="${w * 0.62}" cy="${h * 0.58}" r="${r * 0.3}" fill="url(#sun)"/>
<path d="M0 ${h * 0.68} Q ${w * 0.25} ${h * 0.6} ${w * 0.5} ${h * 0.7} T ${w} ${h * 0.66} V ${h} H 0 Z" fill="hsl(${hue + 230} 35% 22%)"/>
<rect y="${h * 0.8}" width="${w}" height="${h * 0.2}" fill="hsl(${hue + 210} 45% 30%)" opacity="0.8"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

/** A silent WAV of `ms` milliseconds as a `data:` URL (8 kHz, 8 bit, mono). */
export const silentWav = (ms: number) => {
  const samples = Math.round((8000 * ms) / 1000);
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8 bit silence
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(binary)}`;
};

/** A text file as a `data:` URL. */
export const fileUrl = (text: string) => `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;

/** Resolves these `mxc://` URIs for the media views inside (`MediaUrlContext`): loaded media in stories. */
export const MediaUrls: FC<{ urls: Record<string, string>; children: ReactNode }> = ({ urls, children }) => (
  <MediaUrlContext.Provider value={(mxc) => urls[mxc]}>{children}</MediaUrlContext.Provider>
);

// A whole timeline (thread_tail stories: the extra panel next to it)
import { TimelineView } from "../TimelineView";

/** A user with a long name (the thread_tail stories). */
export const DAVE = "@dave.with.a.rather.long.localpart:example.org";

/**
 * The whole timeline view (with its extra panel) of `events`, in a box of at most `width` × `height`
 * px (it shrinks to the viewport): the panel is a drawer below 640 px of width, a split above.
 * Stories using it want `parameters: { layout: "fullscreen" }`.
 */
export const TimelineStory: FC<{ events: MatrixEvent[]; width?: number; height?: number }> = ({ events, width = 420, height = 600 }) => (
  <div style={{ display: "flex", width, maxWidth: "100vw", height, maxHeight: "100vh" }}>
    <TimelineView vm={buildTimeline(events)} pagination={{ status: "idle", atStart: true }} onNearTop={() => {}} />
  </div>
);

// Media in threads (thread_start, thread_tail and thread panel stories)

/** `e` (a media message, gallery or sticker from the helpers above) as a reply in the thread of `root`. */
export const inThread = (root: MatrixEvent, e: MatrixEvent): MatrixEvent => ({ ...e, content: { ...e.content, "m.relates_to": { rel_type: "m.thread", event_id: root.event_id } } });
