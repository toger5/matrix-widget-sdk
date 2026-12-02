/**
 * A message with its media, wherever a message is shown: the media of `MessageFields` (`media`,
 * `gallery`, a sticker's image) as `Message`'s attachment, the caption as its body. The media item
 * views and the thread views (the root of `thread_start`, the thread panel) use it; the thread
 * tail's compact cards use `previewText` instead.
 */
import type { FC } from "react";

import type { MessageFields } from "../../timeline/viewModel";
import { count } from "./format";
import { GalleryMedia, split } from "./GalleryItemView";
import { MediaAttachment } from "./MediaAttachment";
import type { FrameMax } from "./MediaFrame";
import { Message } from "./Message";
import { StickerImage } from "./StickerItemView";

/** `msgtype` of a sticker's `MessageFields` (viewModel.ts). */
const STICKER = "m.sticker";

/**
 * The caption of a message with media: the media's caption (spec v1.10: `body` differing from
 * `filename`), a gallery's body; a sticker has none (its description is the image's alt text).
 */
const captionOf = (message: MessageFields): string => {
  if (message.msgtype === STICKER) return "";
  if (message.gallery) return message.message_body.trim() === "" ? "" : message.message_body;
  return message.media?.caption ?? "";
};

/** The media of a message as `Message`'s attachment, or `undefined` when it has none. `max` bounds an image or video frame (the gallery grid: `--gallery-w`). */
export const messageAttachment = (message: MessageFields, max?: FrameMax) => {
  if (message.msgtype === STICKER && message.media) return <StickerImage media={message.media} body={message.message_body} />;
  if (message.gallery) return <GalleryMedia items={message.gallery} />;
  if (message.media) return <MediaAttachment media={message.media} alt={message.media.caption !== undefined ? message.media.filename : undefined} max={max} />;
  return undefined;
};

/**
 * A message with its media: a `Message` with the media as its attachment and the caption as its
 * body (no body line without one; "(edited)" then on the header line), or a plain `Message`.
 */
export const MessageWithMedia: FC<{ message: MessageFields; max?: FrameMax }> = ({ message, max }) => {
  const attachment = messageAttachment(message, max);
  return attachment === undefined ? <Message message={message} /> : <Message message={{ ...message, message_body: captionOf(message) }} attachment={attachment} />;
};

/**
 * One line of text for a message in a small preview (the thread tail's card and context line): the
 * body of a text message, the caption of media; without a caption what was sent (`phrase`: "sent
 * an image", "sent 3 images", "sent a sticker") or, for audio and files, the file name; a sticker's
 * description.
 */
export const previewText = (message: MessageFields): { text: string; phrase: boolean } => {
  const text = (t: string) => ({ text: t, phrase: false });
  const phrase = (t: string) => ({ text: `sent ${t}`, phrase: true });
  if (message.msgtype === STICKER) return message.message_body.trim() ? text(message.message_body) : phrase("a sticker");
  const caption = captionOf(message);
  if (caption.trim() !== "") return text(caption);
  if (message.gallery) {
    const { visual, other } = split(message.gallery);
    const n = message.gallery.length;
    if (n === 0) return phrase("a gallery");
    if (other.length === 0 && visual.every((m) => m.mediatype === "m.image")) return phrase(n === 1 ? "an image" : count(n, "image"));
    if (other.length === 0 && visual.every((m) => m.mediatype === "m.video")) return phrase(n === 1 ? "a video" : count(n, "video"));
    return phrase(count(n, "file"));
  }
  if (message.media?.mediatype === "m.image") return phrase("an image");
  if (message.media?.mediatype === "m.video") return phrase("a video");
  if (message.media) return text(message.media.filename);
  return text(message.message_body);
};
