import "./MediaFrame.css";

import { type CSSProperties, type FC, useState } from "react";

import type { MediaFields } from "../../timeline/viewModel";
import { duration } from "./format";
import { iconFor, MediaIcon } from "./MediaIcons";
import { FileName, MediaSummary, mediaLabel, mediaTitle } from "./MediaSummary";
import { useMediaUrl } from "./MediaUrlContext";

export interface FrameMax {
  width: number;
  height: number;
}

/** The frame's default bounds: 360 px wide, 320 px tall. */
export const FRAME_MAX: FrameMax = { width: 360, height: 320 };
/** The narrowest placeholder (room for its icon and text), unless `max` is smaller; a loaded image may be narrower. */
const MIN_WIDTH = 160;
/** Ratios beyond these are clamped (and cover-cropped once loaded). */
const MIN_RATIO = 0.5;
const MAX_RATIO = 2.4;

/**
 * The frame's width (px) and aspect ratio (w/h) for this media within `max`: the ratio of its
 * `width`/`height` clamped to [0.5, 2.4] (unknown: 4/3, video 16/9); the width its natural width,
 * at most what `max` allows at that ratio (unknown: 240), and at least 160 unless `loaded` (a
 * loaded small image is shown at its own size, not upscaled).
 */
export const frameSize = (media: MediaFields, max: FrameMax = FRAME_MAX, loaded = false) => {
  const known = media.width !== undefined && media.height !== undefined && media.width > 0 && media.height > 0;
  const fallback = media.mediatype === "m.video" ? 16 / 9 : 4 / 3;
  const ratio = known ? clamp(media.width! / media.height!, MIN_RATIO, MAX_RATIO) : fallback;
  const upper = Math.min(max.width, max.height * ratio);
  const width = clamp(media.width ?? 240, loaded && known ? 0 : Math.min(MIN_WIDTH, upper), upper);
  return { width: Math.round(width), ratio };
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export interface MediaFrameProps {
  /** An image or a video (`m.image`, `m.video`; a sticker is an `m.image`). */
  media: MediaFields;
  /** Bounds of the frame (default 360×320); ignored with `fill`. */
  max?: FrameMax;
  /** Fills its parent box instead of sizing itself (gallery tiles); the parent sets the size. */
  fill?: boolean;
  /**
   * What the placeholder shows: `"full"` (default) the icon, the file name and the size; `"icon"`
   * only the icon (stickers, small gallery tiles). A frame shorter than 96 px shows only the icon anyway.
   */
  details?: "full" | "icon";
  /** No background and no ring once loaded (stickers: transparent images). */
  bare?: boolean;
  /**
   * The loaded image's alt text; default the caption, else the file name. Pass the file name when
   * the caption is shown next to the frame anyway (MediaItemView), so it is not read twice.
   */
  alt?: string;
}

/**
 * An image or video in a rounded frame with the right aspect ratio. While nothing resolves its URL
 * (`MediaUrlContext`) it is a placeholder: the type icon, the file name (middle ellipsis) and the
 * size, a lock chip when encrypted, and for video a play badge and a duration chip; the placeholder
 * is one `role="img"` named like "Video clip.mp4, 1:05, 4.2 MB, not loaded" (`mediaLabel`).
 * Loaded: an `<img>`, never wider than its natural size (back to the placeholder when it fails to
 * load), or a `<video controls>`. A video whose thumbnail resolves but not the video itself shows
 * the thumbnail with the badge and the chip (`poster`).
 *
 * The root is `.media-frame` with `data-mediatype`, `data-state` (`placeholder`, `poster`,
 * `loaded`), `data-mxc` and every detail in its title.
 */
export const MediaFrame: FC<MediaFrameProps> = ({ media, max = FRAME_MAX, fill = false, details = "full", bare = false, alt }) => {
  const url = useMediaUrl(media);
  const thumbnail = useMediaUrl(media, "thumbnail");
  const [failed, setFailed] = useState<string | undefined>(undefined);
  const video = media.mediatype === "m.video";
  const src = video ? url : (url ?? thumbnail);
  const state = src !== undefined && failed !== src ? "loaded" : video && thumbnail !== undefined && failed !== thumbnail ? "poster" : "placeholder";
  const { width, ratio } = frameSize(media, max, state === "loaded" && !video);
  const style = fill ? undefined : ({ "--frame-w": `${width}px`, "--frame-ratio": ratio } as CSSProperties);
  const description = alt ?? media.caption ?? media.filename;

  return (
    <div
      className="media-frame"
      data-mediatype={media.mediatype}
      data-state={state}
      data-mxc={media.url}
      data-fill={fill || undefined}
      data-bare={bare || undefined}
      data-details={details}
      title={mediaTitle(media)}
      style={style}
      {...(state === "loaded" ? {} : { role: "img", "aria-label": mediaLabel(media, state === "poster" ? "preview" : "not loaded") })}
    >
      {state === "loaded" && !video && <img src={src} alt={description} loading="lazy" decoding="async" onError={() => setFailed(src)} />}
      {state === "loaded" && video && (
        <video src={src} poster={thumbnail} controls preload="metadata" aria-label={description} />
      )}
      {state === "poster" && <img src={thumbnail} alt="" decoding="async" onError={() => setFailed(thumbnail)} />}
      {state !== "loaded" && (
        <div className="overlay" aria-hidden="true">
          {state === "placeholder" && (
            <div className="stack">
              {video ? (
                <span className="badge">
                  <MediaIcon name="play" size={20} />
                </span>
              ) : (
                <span className="type-icon">
                  <MediaIcon name={iconFor(media.mediatype)} />
                </span>
              )}
              {details === "full" && (
                <>
                  <FileName name={media.filename} className="name" />
                  <MediaSummary media={media} fields={["size"]} />
                </>
              )}
            </div>
          )}
          {state === "poster" && (
            <span className="badge">
              <MediaIcon name="play" size={20} />
            </span>
          )}
          {media.encrypted && (
            <span className="chip" data-pos="start">
              <MediaIcon name="lock" size={12} />
            </span>
          )}
          {video && media.duration_ms !== undefined && (
            <span className="chip" data-pos="end">
              {duration(media.duration_ms)}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
