import "./MediaSummary.css";

import type { FC } from "react";

import type { MediaFields } from "../../timeline/viewModel";
import { bytes, duration } from "./format";
import { MediaIcon, typeName } from "./MediaIcons";

export type MediaSummaryField = "name" | "lock" | "duration" | "size" | "format" | "mimetype" | "dimensions";

/**
 * The compact metadata line of a file: `🔒 1:05 · 4.2 MB`, in `--fs-xs`, muted. `fields` picks and
 * orders the parts (default lock, duration, size); a part the media does not have is left out, and
 * nothing is rendered when no part is left. The lock is an icon whose text ("Encrypted") is only
 * for screen readers. The title has every detail, the `mxc://` URI included (`mediaTitle`).
 * Used by the media cards and the frame's placeholder; galleries can use it per item.
 */
export const MediaSummary: FC<{ media: MediaFields; fields?: MediaSummaryField[] }> = ({ media, fields = ["lock", "duration", "size"] }) => {
  const lock = fields.includes("lock") && media.encrypted;
  const parts = fields
    .map((field) => {
      switch (field) {
        case "name":
          return media.filename || undefined;
        case "duration":
          return media.duration_ms !== undefined ? duration(media.duration_ms) : undefined;
        case "size":
          return media.size !== undefined ? bytes(media.size) : undefined;
        case "format":
          return fileFormat(media);
        case "mimetype":
          return media.mimetype;
        case "dimensions":
          return dimensions(media);
        case "lock":
          return undefined;
      }
    })
    .filter((part) => part !== undefined);
  if (!lock && parts.length === 0) return null;
  return (
    <span className="media-summary" title={mediaTitle(media)}>
      {lock && (
        <span className="lock">
          <MediaIcon name="lock" size={12} />
          <span className="visually-hidden">Encrypted{parts.length > 0 ? ", " : ""}</span>
        </span>
      )}
      <span className="parts">{parts.join(" · ")}</span>
    </span>
  );
};

/**
 * A file name that keeps its end: `2026-11-27 Quarterly pl….docx`. Names up to 24 characters are
 * one text that ellipsizes at its end (rarely needed). A longer name is split: the start shrinks
 * with an ellipsis, the tail stays (`fileNameTail`: the extension, plus a short last word); the full
 * name is the title.
 *
 * Split, the visible head and tail are `aria-hidden` and not selectable, and the full name is a
 * visually hidden text: screen readers read one name and copying it gives the whole name (two flex
 * items would read as "Voice m essage.ogg" and copy with a line break).
 */
export const FileName: FC<{ name: string; className?: string }> = ({ name, className }) => {
  const split = name.length > 24 ? name.length - fileNameTail(name).length : name.length;
  const classes = `file-name${className ? ` ${className}` : ""}`;
  if (split >= name.length || split <= 0)
    return (
      <span className={classes} title={name} dir="auto">
        <span className="head">{name}</span>
      </span>
    );
  return (
    <span className={classes} title={name} dir="auto" data-split="">
      <span className="visually-hidden">{name}</span>
      <span className="head" aria-hidden="true">
        {name.slice(0, split)}
      </span>
      <span className="tail" aria-hidden="true">
        {name.slice(split)}
      </span>
    </span>
  );
};

/**
 * The end of a long file name that `FileName` always shows: the extension (`.docx`), plus the word
 * before it when that is short and starts after a separator (`v3.pdf`, `(1).png`), so the tail
 * never starts inside a word; without an extension the last 6 characters.
 */
export const fileNameTail = (name: string) => {
  const extension = /\.[a-z0-9]{1,5}$/i.exec(name)?.[0];
  if (!extension) return name.slice(-6);
  const stem = name.slice(0, -extension.length);
  const word = /[\s_\-–—]([^\s_\-–—]{1,5})$/.exec(stem)?.[1];
  return (word ?? "") + extension;
};

/**
 * A short name of the file's format: the extension (`DOCX`), else a short mimetype subtype (`PDF`),
 * else the mimetype; `undefined` without either. The full mimetype is in `mediaTitle`.
 */
export const fileFormat = (media: MediaFields) => {
  const extension = /\.([a-z0-9]{1,5})$/i.exec(media.filename)?.[1];
  if (extension) return extension.toUpperCase();
  const subtype = media.mimetype?.split("/")[1];
  return subtype && /^[a-z0-9.+-]{1,10}$/i.test(subtype) ? subtype.toUpperCase() : media.mimetype;
};

/** `1600×1067`, or `undefined`. */
export const dimensions = (media: MediaFields) => (media.width !== undefined && media.height !== undefined ? `${media.width}×${media.height}` : undefined);

/**
 * Every detail as plain text, for a title: name, then type · mimetype · dimensions · duration ·
 * size · encrypted, then the `mxc://` URI.
 */
export const mediaTitle = (media: MediaFields) =>
  [
    media.filename,
    [typeName(media.mediatype), media.mimetype, dimensions(media), media.duration_ms !== undefined ? duration(media.duration_ms) : undefined, media.size !== undefined ? bytes(media.size) : undefined, media.encrypted ? "encrypted" : undefined]
      .filter((d) => d !== undefined)
      .join(" · "),
    media.url,
  ]
    .filter((line) => line)
    .join("\n");

/**
 * `Video clip.mp4, 1:05, 4.2 MB` plus `extra` and `, encrypted`: the accessible name of a file (the
 * duration only for media that have one).
 */
export const mediaLabel = (media: MediaFields, ...extra: string[]) =>
  [
    `${typeName(media.mediatype)} ${media.filename}`.trim(),
    media.duration_ms !== undefined ? duration(media.duration_ms) : undefined,
    media.size !== undefined ? bytes(media.size) : undefined,
    ...extra,
    media.encrypted ? "encrypted" : undefined,
  ]
    .filter((d) => d)
    .join(", ");
