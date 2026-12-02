import "./GalleryItemView.css";

import { type FC, type ReactNode, useCallback, useContext, useEffect, useId, useRef, useState } from "react";

import type { GalleryItem, MediaFields } from "../../timeline/viewModel";
import { bytes, count, duration } from "./format";
import { MediaCard } from "./MediaCard";
import { frameSize, MediaFrame } from "./MediaFrame";
import { typeName } from "./MediaIcons";
import { dimensions } from "./MediaSummary";
import { MediaUrlContext, type ResolveMediaUrl } from "./MediaUrlContext";
import { Message } from "./Message";

/** Tiles shown while the grid is collapsed; more items put "+N" on the last one. */
const COLLAPSED_TILES = 4;

/** Images and videos (the grid), and everything else (audio, files, unknown itemtypes: cards), each in item order. */
export const split = (items: MediaFields[]) => ({
  visual: items.filter(isVisual),
  other: items.filter((media) => !isVisual(media)),
});
const isVisual = (media: MediaFields) => media.mediatype === "m.image" || media.mediatype === "m.video";

/**
 * An image collection (MSC4274), with its latest edit, laid out like a media message (MediaItemView):
 * a `Message` with the media as its attachment (`GalleryMedia`) and the caption as its body (no
 * body line without a caption; an edit then puts "(edited)" on the header line), then the item
 * list folded (`.gallery-details`) in the body column.
 *
 * The folded list (`.gallery-items`) has every item in the original order with all its details
 * (type, mimetype, dimensions, duration, size, its caption, the `mxc://` URI): what the grid crops
 * or hides.
 */
export const GalleryItemView: FC<{ item: GalleryItem }> = ({ item }) => {
  const caption = item.caption.trim() === "" ? undefined : item.caption;
  return (
    <div className="gallery" data-msgtype={item.msgtype} data-captioned={caption !== undefined || undefined}>
      <Message message={{ ...item, message_body: caption ?? "" }} attachment={<GalleryMedia items={item.items} />} />
      {item.items.length > 0 && <GalleryDetails items={item.items} />}
    </div>
  );
};

/**
 * The media of a gallery (`.gallery-media`, a group named "Gallery, N items"): the images and
 * videos as one grid of `MediaFrame`s (`.gallery-grid[data-count]`: 1 its own ratio like a media
 * message, 2 side by side, 3 one big and two stacked, 4 and more 2×2 with "+N" on the fourth tile,
 * a button that shows every tile in two columns), then audio, files and unknown itemtypes as
 * `MediaCard`s in item order. Everything is at most `--gallery-w` wide (default 360 px, a single
 * image). Items' own captions show on their tiles. Also the attachment of a gallery in a thread.
 */
export const GalleryMedia: FC<{ items: MediaFields[] }> = ({ items }) => {
  const { visual, other } = split(items);
  return (
    <div className="gallery-media" role="group" aria-label={`Gallery, ${count(items.length, "item")}`}>
      {visual.length > 0 && <GalleryGrid items={visual} />}
      {other.map((media, i) => (
        <MediaCard key={i} media={media} />
      ))}
      {items.length === 0 && <p className="gallery-empty">empty gallery</p>}
    </div>
  );
};

/**
 * The images and videos as one grid. With more than four, the fourth tile carries a "+N" button
 * that expands the grid to all tiles (two columns), and "Show less" (at the end of the row below
 * the grid) collapses it again; focus moves to the button that replaces the pressed one.
 *
 * A tile with a caption of its own shows it in a chip at its bottom (`.gallery-tile-caption`, one
 * line, the whole caption in its title); the frame then takes the file name as alt text, so the
 * caption is not read twice. Videos in a grid of several are never players: their tile shows only
 * the thumbnail (`PosterOnly`).
 */
const GalleryGrid: FC<{ items: MediaFields[] }> = ({ items }) => {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const toggled = useRef(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const less = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    (expanded ? less : moreButton).current?.focus();
  }, [expanded]);
  const toggle = () => {
    toggled.current = true;
    setExpanded(!expanded);
  };

  const several = items.length > 1;
  const hidden = items.length - COLLAPSED_TILES;
  const shown = expanded || hidden <= 0 ? items : items.slice(0, COLLAPSED_TILES);
  return (
    <div className="gallery-mosaic">
      <ul className="gallery-grid" id={id} data-count={Math.min(items.length, COLLAPSED_TILES)} data-expanded={expanded || undefined} data-odd={shown.length % 2 === 1 || undefined}>
        {shown.map((media, i) => {
          const more = !expanded && hidden > 0 && i === COLLAPSED_TILES - 1;
          const caption = media.caption?.trim() ? media.caption : undefined;
          const video = media.mediatype === "m.video";
          const frame = <MediaFrame media={media} fill={several} details={several && video ? "icon" : "full"} alt={caption !== undefined ? media.filename : undefined} />;
          return (
            <li
              key={i}
              className="gallery-tile"
              data-mediatype={media.mediatype}
              data-more={more || undefined}
              // alone, the tile is as wide as the frame's placeholder (a loaded image is at most that), for the caption chip
              style={several ? undefined : { inlineSize: `min(100%, ${frameSize(media).width}px)` }}
            >
              {several && video ? <PosterOnly media={media}>{frame}</PosterOnly> : frame}
              {caption !== undefined && (
                <span className="gallery-tile-caption" dir="auto" title={caption}>
                  {caption}
                </span>
              )}
              {more && (
                <button ref={moreButton} type="button" className="gallery-more" aria-expanded="false" aria-controls={id} aria-label={`Show ${count(hidden, "more item")}`} onClick={toggle}>
                  +{hidden}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {expanded && (
        <button ref={less} type="button" className="gallery-less" aria-expanded="true" aria-controls={id} onClick={toggle}>
          Show less
        </button>
      )}
    </div>
  );
};

/**
 * Resolves everything but the video file itself, so a video tile stays a poster (its thumbnail) or
 * a placeholder: no download of the whole video, no `<video controls>` in a small tile.
 */
const PosterOnly: FC<{ media: MediaFields; children: ReactNode }> = ({ media, children }) => {
  const parent = useContext(MediaUrlContext);
  const resolve = useCallback<ResolveMediaUrl>((mxc, hints) => (mxc === media.url && mxc !== media.thumbnail_url ? undefined : parent(mxc, hints)), [parent, media.url]);
  return <MediaUrlContext.Provider value={resolve}>{children}</MediaUrlContext.Provider>;
};

/**
 * Every item folded: "N items · total size" (the total only when every size is known), then one
 * line per item: its name, then type · mimetype · dimensions · duration · size · encrypted, its
 * caption, and its `mxc://` URI.
 */
const GalleryDetails: FC<{ items: MediaFields[] }> = ({ items }) => {
  const sizes = items.map((media) => media.size);
  const total = sizes.every((size) => size !== undefined) ? bytes(sizes.reduce((a, b) => a + b, 0)) : undefined;
  return (
    <details className="gallery-details">
      <summary>{[count(items.length, "item"), total].filter((part) => part).join(" · ")}</summary>
      <ol className="gallery-items">
        {items.map((media, i) => (
          <li key={i}>
            <span className="name">{media.filename}</span> · <span className="meta">{details(media)}</span>
            {media.caption !== undefined && (
              <>
                {" "}
                <span className="caption" dir="auto">
                  “{media.caption}”
                </span>
              </>
            )}
            {media.url !== undefined && (
              <>
                {" "}
                <span className="url">{media.url}</span>
              </>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
};

/** `Video · video/mp4 · 1920×1080 · 25:00 · 4.2 MB · encrypted`: every detail of an item the grid can't show. */
const details = (media: MediaFields) =>
  [
    typeName(media.mediatype),
    media.mimetype,
    dimensions(media),
    media.duration_ms !== undefined ? duration(media.duration_ms) : undefined,
    media.size !== undefined ? bytes(media.size) : undefined,
    media.encrypted ? "encrypted" : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(" · ");
