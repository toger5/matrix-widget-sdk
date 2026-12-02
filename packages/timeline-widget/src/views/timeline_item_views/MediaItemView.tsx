import "./MediaItemView.css";

import type { FC } from "react";

import type { MediaItem } from "../../timeline/viewModel";
import { MessageWithMedia } from "./MessageMedia";

/**
 * An image, video, audio or file message, with its latest edit: a `Message` with the media as its
 * attachment (`MediaAttachment`) and the caption as its body (`MessageWithMedia`). In DOM and
 * reading order: header, media, caption. Without a caption there is no body line (the file name is
 * in the media); an edit then puts "(edited)" on the header line. The loaded image's alt is the
 * file name when the caption is shown, so the caption is not read twice.
 */
export const MediaItemView: FC<{ item: MediaItem }> = ({ item }) => (
  <div className="media-message" data-msgtype={item.msgtype} data-captioned={item.media.caption !== undefined || undefined}>
    <MessageWithMedia message={item} />
  </div>
);
