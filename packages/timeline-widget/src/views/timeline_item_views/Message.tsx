import "./Message.css";

import type { CSSProperties, FC, ReactNode } from "react";

import type { MessageFields } from "../../timeline/viewModel";
import { Avatar, displayName } from "./Avatar";
import { time } from "./format";

/** The msgtypes whose body is a file name or a place: shown with a chip naming the type. */
const CHIP_MSGTYPES = ["m.image", "m.video", "m.audio", "m.file", "m.location"];

export interface MessageProps {
  message: MessageFields;
  /**
   * `"default"`: a 32 px avatar column, name and time above the body (a message, a thread root, the
   * replies in the thread panel). `"compact"`: a 20 px avatar on the header line, the body in
   * `--fs-s` below it (the latest reply of a thread tail and its stacked preview).
   */
  variant?: "default" | "compact";
  /** Clamps the body to this many lines, with an ellipsis (stacked previews); `undefined` shows all of it. */
  maxLines?: number;
  /**
   * Media shown between the header and the body, in the body column (`.attachment`): an image,
   * a gallery, a sticker, … With an attachment there is no msgtype chip, `message_body` is the
   * caption (pass `""` for none: no body line then), and "(edited)" moves to the header line when
   * there is no caption.
   */
  attachment?: ReactNode;
}

/**
 * A message: avatar, sender's name (full user id in its title), time (full date in its title) and
 * the body (line breaks kept, long words wrapped), with "(edited)" at its end. Shared by the
 * `message`, `media`, `gallery`, `sticker`, `thread_start` (the root) and `thread_tail` (the
 * replies) views and the thread panel; looks in `Message.css`.
 *
 * msgtypes: `m.emote` starts the body with the sender's name, in italics; `m.notice` (bots) is
 * muted; media and `m.location` get a chip with their type before the body (a file name; not
 * with an attachment); any
 * other is shown like `m.text`. An empty body shows "empty message".
 *
 * With an `attachment` (media, gallery and sticker items, media in threads: `MessageMedia`) the DOM
 * and reading order is header, attachment, caption (the body); see `MessageProps.attachment`.
 *
 * Class names the e2e specs rely on: `.sender`, `.time`, `.body`, `.edited`; the space before
 * `.edited` keeps "hello (edited)" in the text.
 *
 * Using it:
 * - It is block content (a `<div>` with a `<p>`): never nest it in a `<button>`, an `<a>` or a text
 *   run. To make a message (or a stack of them) clickable, put it in a `position: relative` box and
 *   add a sibling `<button>` with its own short `aria-label` (e.g. "Open thread, 3 replies") that
 *   covers the box (`position: absolute; inset: 0`); otherwise the whole message (initial, name,
 *   time, body) becomes the button's name.
 * - It has no outer spacing. A row that shows a `"default"` message uses `padding-top: var(--sp-3)`
 *   (12 px, see `MessageItemView.css`), so a thread root among messages should do the same.
 */
export const Message: FC<MessageProps> = ({ message, variant = "default", maxLines, attachment }) => {
  const date = new Date(message.timestamp);
  const name = displayName(message.sender);
  const empty = message.message_body.trim() === "";
  const chip = attachment === undefined && CHIP_MSGTYPES.includes(message.msgtype) ? message.msgtype.replace(/^m\./, "") : undefined;
  // with an attachment, an empty body is no caption: no body line, "(edited)" on the header line
  const bodyless = attachment !== undefined && empty;
  return (
    <div
      className="message"
      data-variant={variant}
      data-msgtype={message.msgtype}
      data-attachment={attachment !== undefined || undefined}
      data-clamped={maxLines !== undefined || undefined}
      style={maxLines !== undefined ? ({ "--msg-lines": maxLines } as CSSProperties) : undefined}
    >
      <Avatar userId={message.sender} size={variant === "compact" ? "s" : "m"} />
      <div className="header">
        <span className="sender" title={message.sender} dir="auto">
          {name}
        </span>
        <time className="time" dateTime={date.toISOString()} title={date.toLocaleString([], { dateStyle: "full", timeStyle: "short" })}>
          {time(message.timestamp)}
        </time>
        {bodyless && message.edited && <span className="edited">(edited)</span>}
      </div>
      {attachment !== undefined && <div className="attachment">{attachment}</div>}
      {!bodyless && (
        <p className="body" dir="auto" data-empty={empty || undefined}>
          {chip && <span className="msgtype">{chip}</span>}
          {message.msgtype === "m.emote" && !empty && <span className="emote-sender">{name} </span>}
          {empty ? "empty message" : message.message_body}
          {message.edited && (
            <>
              {" "}
              <span className="edited">(edited)</span>
            </>
          )}
        </p>
      )}
    </div>
  );
};
