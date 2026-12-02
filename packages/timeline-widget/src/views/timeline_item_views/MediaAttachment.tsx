import type { FC } from "react";

import type { MediaFields } from "../../timeline/viewModel";
import { MediaCard } from "./MediaCard";
import { type FrameMax, MediaFrame } from "./MediaFrame";

/**
 * The media of a message: a `MediaFrame` for `m.image` and `m.video`, a `MediaCard` for anything
 * else (audio, file). `alt` and `max` go to the frame (see `MediaFrameProps`).
 */
export const MediaAttachment: FC<{ media: MediaFields; alt?: string; max?: FrameMax }> = ({ media, alt, max }) =>
  media.mediatype === "m.image" || media.mediatype === "m.video" ? <MediaFrame media={media} alt={alt} max={max} /> : <MediaCard media={media} />;
