import type { FC, ReactNode } from "react";

export type MediaIconName = "image" | "video" | "audio" | "file" | "lock" | "play" | "pause" | "download";

/** 24×24 paths; outlines use the stroke, `play` and `pause` are filled. */
const PATHS: Record<MediaIconName, ReactNode> = {
  image: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="9.5" r="1.75" />
      <path d="M4 17l4.5-4.5 3.5 3.5 3-3 5 5" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="6" width="13" height="12" rx="2.5" />
      <path d="M16 10.5l5-3v9l-5-3z" />
    </>
  ),
  audio: (
    <>
      <path d="M9 17.5V6l11-2v11.5" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="15.5" r="2.5" />
    </>
  ),
  file: (
    <>
      <path d="M13.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" />
      <path d="M13.5 3v5.5H19" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
    </>
  ),
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />,
  pause: (
    <g fill="currentColor" stroke="none">
      <rect x="6.5" y="5" width="4" height="14" rx="1" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" />
    </g>
  ),
  download: <path d="M12 4v11m-5-5l5 5 5-5M5 20h14" />,
};

/** An inline SVG icon in `currentColor`, decorative (`aria-hidden`): name the thing in its control or text. */
export const MediaIcon: FC<{ name: MediaIconName; size?: 12 | 16 | 20 | 24 }> = ({ name, size = 24 }) => (
  <svg
    className="media-icon"
    data-icon={name}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={size <= 16 ? 2.25 : 1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {PATHS[name]}
  </svg>
);

/** The icon of a media type (`m.image`, `m.video`, `m.audio`; anything else is a file). */
export const iconFor = (mediatype: string): MediaIconName => (mediatype === "m.image" ? "image" : mediatype === "m.video" ? "video" : mediatype === "m.audio" ? "audio" : "file");

/** "Image", "Video", "Audio", "File": the type's name in accessible labels. */
export const typeName = (mediatype: string) => ({ image: "Image", video: "Video", audio: "Audio", file: "File" })[iconFor(mediatype) as "image" | "video" | "audio" | "file"];
