import "./StickerItemView.css";

import { type CSSProperties, type FC, useContext, useState } from "react";

import type { MediaFields, StickerItem } from "../../timeline/viewModel";
import { MediaIcon } from "./MediaIcons";
import { mediaTitle } from "./MediaSummary";
import { MediaUrlContext, useMediaUrl } from "./MediaUrlContext";
import { Message } from "./Message";

/** A sticker's long side is kept between these (px): emoji-like, never growing with the pane. */
const MIN_SIDE = 64;
const MAX_SIDE = 160;
/** Its size when neither `info` nor the loaded image tell it. */
const UNKNOWN_SIDE = 120;
/** Ratios beyond 1:3 and 3:1 are clamped (a loaded image is contained, never cropped). */
const MAX_RATIO = 3;

/**
 * The sticker's box (px) for its intended display size `w`×`h` (`info.w`/`info.h`, spec: "the
 * intended display size"): the ratio clamped to 1:3 … 3:1, the long side to 64 … 160. Unknown: a
 * 120 px square.
 */
export const stickerBox = (w: number | undefined, h: number | undefined) => {
  if (!w || !h || w <= 0 || h <= 0) return { width: UNKNOWN_SIDE, height: UNKNOWN_SIDE, known: false };
  const ratio = clamp(w / h, 1 / MAX_RATIO, MAX_RATIO);
  const side = clamp(Math.max(w, h), MIN_SIDE, MAX_SIDE);
  return ratio >= 1 ? { width: side, height: Math.round(side / ratio), known: true } : { width: Math.round(side * ratio), height: side, known: true };
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The accessible name of a sticker that is not shown: "Sticker: Party parrot, encrypted, not loaded". */
const stickerLabel = (media: MediaFields, body: string) => [body ? `Sticker: ${body}` : "Sticker", media.encrypted ? "encrypted" : undefined, "not loaded"].filter((p) => p).join(", ");

/**
 * An `m.sticker` event: a `Message` (avatar, name, time) with the sticker as its attachment
 * (`StickerImage`) and no body.
 */
export const StickerItemView: FC<{ item: StickerItem }> = ({ item }) => (
  <div className="sticker-message">
    <Message
      message={{ event_id: item.event_id, sender: item.sender, timestamp: item.timestamp, msgtype: "m.sticker", message_body: "", edited: false, media: item.media, gallery: undefined }}
      attachment={<StickerImage media={item.media} body={item.body} />}
    />
  </div>
);

/**
 * A sticker, not framed: once its URL resolves (`MediaUrlContext`; the original, or its thumbnail
 * when there is no original or it failed to load) it is the bare image, transparent parts on the
 * timeline, with the description (`body`) as its alt text. Until then (and when it fails to load)
 * it is a soft placeholder of the same size with the image icon and a lock when encrypted, and the
 * description as a muted caption below (2 lines at most; the placeholder's label has all of it).
 *
 * Size: `stickerBox` of `info.w`/`info.h`, else of the loaded image's natural size, else 120 px.
 * Every detail (type, mimetype, dimensions, size, encrypted, `mxc://`) is in the box's title.
 * Nothing to activate: no focus stop.
 *
 * Root `.sticker-media`; the box is `.sticker[data-state="placeholder"|"loaded"][data-mxc]`, the
 * caption `.sticker-caption`. Also the attachment of a sticker in a thread.
 */
export const StickerImage: FC<{ media: MediaFields; body: string }> = ({ media, body }) => {
  const resolve = useContext(MediaUrlContext);
  const url = useMediaUrl(media);
  const [failed, setFailed] = useState<string | undefined>(undefined);
  // The thumbnail only when the original can't be shown: asking the widget's resolver starts a
  // download (MediaDownloads.url), and the original of a sticker is small and usually arrives.
  // (A download of the original that fails leaves the placeholder: the resolver can't tell
  // "failed" from "still loading".)
  const originalUnusable = media.url === undefined || (url !== undefined && failed === url);
  const thumbnailMxc = originalUnusable ? media.thumbnail_url : undefined;
  const thumbnail = thumbnailMxc === undefined ? undefined : resolve(thumbnailMxc, { encryption: media.thumbnail_encryption });
  const src = originalUnusable ? thumbnail : url;
  const [natural, setNatural] = useState<{ w: number; h: number } | undefined>(undefined);
  const loaded = src !== undefined && failed !== src;

  const info = stickerBox(media.width, media.height);
  const box = !info.known && loaded && natural ? stickerBox(natural.w, natural.h) : info;
  const style = { "--sticker-w": `${box.width}px`, "--sticker-ratio": `${box.width} / ${box.height}` } as CSSProperties;
  const caption = body.trim();

  return (
    <div className="sticker-media" style={style}>
      <div
        className="sticker"
        data-state={loaded ? "loaded" : "placeholder"}
        data-size={info.known ? undefined : "unknown"}
        data-mxc={media.url}
        title={mediaTitle(media)}
        {...(loaded ? {} : { role: "img", "aria-label": stickerLabel(media, caption) })}
      >
        {loaded ? (
          <img
            src={src}
            alt={caption || "Sticker"}
            width={box.width}
            height={box.height}
            decoding="async"
            onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setFailed(src)}
          />
        ) : (
          <>
            <span className="sticker-icon" aria-hidden="true">
              <MediaIcon name="image" />
            </span>
            {media.encrypted && (
              <span className="sticker-lock" aria-hidden="true">
                <MediaIcon name="lock" size={16} />
              </span>
            )}
          </>
        )}
      </div>
      {!loaded && caption && (
        <p className="sticker-caption" dir="auto" aria-hidden="true">
          {caption}
        </p>
      )}
    </div>
  );
};
