/**
 * Events of a thread full of media, shared by the thread_start and thread_tail stories: a photo as
 * the root, then text, an image, a file, a gallery, a video, a sticker, audio and a captioned image
 * as replies. `THREAD_MEDIA_URLS` resolves some of them (loaded); the others stay placeholders.
 */
import type { ReactNode } from "react";

import { ALICE, at, BOB, CAROL, DAVE, fileUrl, gallery, imageUrl, inThread, media, MediaUrls, message, sticker } from "./fixtures";

export const hutPhoto = { filename: "IMG_2041.jpg", body: "The view from the hut this morning", url: "mxc://example.org/hut", info: { mimetype: "image/jpeg", size: 421_888, w: 1600, h: 1067 } };
export const mediaRoot = media("m.image", hutPhoto, { origin_server_ts: at(1) });

export const threadMediaEvents = [
  message("Morning! Anyone up for a hike?", { sender: CAROL, origin_server_ts: at(0) }),
  mediaRoot,
  message("Back at the office, sadly", { sender: DAVE, origin_server_ts: at(2) }),
  inThread(mediaRoot, message("Wow! Where is that?", { sender: BOB, origin_server_ts: at(3) })),
  inThread(mediaRoot, media("m.image", { body: "IMG_3310.jpg", url: "mxc://example.org/peak", info: { mimetype: "image/jpeg", size: 734_003, w: 1080, h: 1440 } }, { sender: CAROL, origin_server_ts: at(4) })),
  inThread(mediaRoot, media("m.file", { body: "trail-map-hochalm.pdf", url: "mxc://example.org/map", info: { mimetype: "application/pdf", size: 2_097_152 } }, { origin_server_ts: at(5) })),
  inThread(
    mediaRoot,
    gallery(
      "Our way up",
      [
        { itemtype: "m.image", body: "way-1.jpg", url: "mxc://example.org/way1", info: { mimetype: "image/jpeg", w: 1600, h: 1200, size: 310_000 } },
        { itemtype: "m.image", body: "way-2.jpg", url: "mxc://example.org/way2", info: { mimetype: "image/jpeg", w: 1200, h: 1600, size: 320_000 } },
        { itemtype: "m.image", body: "way-3.jpg", url: "mxc://example.org/way3", info: { mimetype: "image/jpeg", w: 1600, h: 900, size: 290_000 } },
      ],
      { sender: BOB, origin_server_ts: at(6) },
    ),
  ),
  inThread(mediaRoot, media("m.video", { body: "summit.mp4", url: "mxc://example.org/summit", info: { mimetype: "video/mp4", size: 8_404_019, w: 1280, h: 720, duration: 42_000 } }, { sender: DAVE, origin_server_ts: at(7) })),
  inThread(mediaRoot, sticker("Thumbs up", "mxc://example.org/thumbs", { w: 128, h: 128, mimetype: "image/png" }, { sender: CAROL, origin_server_ts: at(8) })),
  inThread(mediaRoot, media("m.audio", { body: "Voice message.ogg", url: "mxc://example.org/voice", info: { mimetype: "audio/ogg", size: 52_000, duration: 4_000 } }, { sender: BOB, origin_server_ts: at(9) })),
  inThread(mediaRoot, media("m.image", { filename: "IMG_2077.jpg", body: "Sunset from the top", url: "mxc://example.org/sunset", info: { mimetype: "image/jpeg", size: 512_000, w: 1600, h: 1067 } }, { origin_server_ts: at(10) })),
];

/** Loaded media of the thread; the video (`summit`) and the voice message stay placeholders. */
export const THREAD_MEDIA_URLS: Record<string, string> = {
  "mxc://example.org/hut": imageUrl(1600, 1067, 200),
  "mxc://example.org/peak": imageUrl(1080, 1440, 320),
  "mxc://example.org/map": fileUrl("trail map"),
  "mxc://example.org/way1": imageUrl(1600, 1200, 20),
  "mxc://example.org/way2": imageUrl(1200, 1600, 300),
  "mxc://example.org/way3": imageUrl(1600, 900, 100),
  "mxc://example.org/thumbs": imageUrl(128, 128, 40),
  "mxc://example.org/sunset": imageUrl(1600, 1067, 10),
};

/** The thread's media loaded (`THREAD_MEDIA_URLS`). */
export const WithThreadMedia = ({ children }: { children: ReactNode }) => <MediaUrls urls={THREAD_MEDIA_URLS}>{children}</MediaUrls>;
