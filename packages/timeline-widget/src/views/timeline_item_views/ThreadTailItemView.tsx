import "./ThreadTailItemView.css";

import { type FC, useId, useRef, useState } from "react";

import type { MediaFields, MessageFields, ThreadTailItem } from "../../timeline/viewModel";
import { EventList } from "../EventList";
import { useExtraPanel } from "../ExtraPanel";
import { replies as repliesLabel, ThreadPanel } from "../ThreadPanel";
import { Avatar, displayName } from "./Avatar";
import { time } from "./format";
import { split } from "./GalleryItemView";
import { iconFor, MediaIcon } from "./MediaIcons";
import { useMediaUrl } from "./MediaUrlContext";
import { Message } from "./Message";
import { previewText } from "./MessageMedia";

/** How many repliers the footer shows as avatars; the others are "+N". */
const MAX_AVATARS = 3;
/** How many cards peek out behind the latest reply. */
const MAX_GHOSTS = 2;

/** A thread (two speech bubbles), the glyph of the context line, in the avatar column. */
const ThreadGlyph: FC = () => (
  <svg className="glyph" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" />
    <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" />
  </svg>
);

/**
 * The end of a thread, where its last reply was sent: a context line naming the thread (a glyph in
 * the avatar column, "Thread · <root's sender>: <root's body>" on one line), the latest reply on a
 * small stack of cards (one more card behind it per earlier reply, up to two), then who replied and
 * how many replies. The whole tile is one button that opens the thread in the extra panel
 * (`ThreadPanel`); the cards fly into the panel's list. "N events" below lists the raw events
 * (debug).
 *
 * Media in the preview: the card's text is the caption, else what was sent ("sent an image") or
 * the file name (`previewText`; the context line quotes the root the same way), and a small square
 * thumbnail sits at the card's end (`ReplyThumb`).
 *
 * The button covers the tile as a sibling of the cards (a `Message` is block content, so it cannot
 * be inside a button); its name is short, the context line and the latest reply are its description.
 */
export const ThreadTailItemView: FC<{ item: ThreadTailItem }> = ({ item }) => {
  const panel = useExtraPanel();
  const tile = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const latestId = useId();
  const contextId = useId();
  const open = panel.openKey === item.key;

  const latest: MessageFields | undefined = item.latest_reply ?? item.replies.at(-1);
  const depth = latest ? Math.min(item.reply_count - 1, MAX_GHOSTS) : 0;
  // the replies before the latest, oldest first, one per ghost card (undefined: not a message)
  const before = item.replies.filter((r) => r.event_id !== latest?.event_id);
  const ghosts = Array.from({ length: depth }, (_, i) => before.at(i - depth));
  const shown = item.participants.slice(0, MAX_AVATARS);
  const more = item.participants.length - shown.length;
  const date = new Date(item.timestamp);
  const action = open ? "Hide thread" : "View thread";
  const rootText = previewText(item.root);

  const toggle = () => {
    if (open) panel.close();
    else panel.open({ itemKey: item.key, title: "Thread", render: (i) => <ThreadPanel item={i as ThreadTailItem} />, origin: button.current!, morph: tile.current! });
  };

  return (
    <>
      <div className="thread-tail" ref={tile} data-open={open || undefined} data-depth={depth}>
        <p className="context" id={contextId}>
          <ThreadGlyph />
          <span className="label">Thread</span>
          <span className="root" dir="auto">
            <span className="root-sender" title={item.root.sender}>
              {displayName(item.root.sender)}
            </span>
            {rootText.text.trim() !== "" && (rootText.phrase ? <> {rootText.text}</> : <>: {rootText.text}</>)}
          </span>
        </p>
        {latest && (
          <div className="stack">
            {ghosts.map((reply, i) => (
              <div key={reply?.event_id ?? i} className="card ghost" data-level={depth - i} data-morph aria-hidden="true">
                {reply && <PreviewMessage message={reply} />}
              </div>
            ))}
            <div className="card latest" id={latestId} data-morph data-thumb={hasThumb(latest) || undefined}>
              <PreviewMessage message={latest} />
              {hasThumb(latest) && <ReplyThumb message={latest} />}
            </div>
          </div>
        )}
        <div className="footer" aria-hidden="true">
          <span className="participants">
            {shown.map((userId) => (
              <Avatar key={userId} userId={userId} size="s" />
            ))}
            {more > 0 && <span className="more">+{more}</span>}
          </span>
          <span className="replies">{repliesLabel(item.reply_count)}</span>
          {/* the front card shows the time of the latest reply; without a card, the footer does */}
          {!latest && (
            <time className="when" dateTime={date.toISOString()} title={date.toLocaleString([], { dateStyle: "full", timeStyle: "short" })}>
              {time(item.timestamp)}
            </time>
          )}
          <span className="action">
            {action}
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </span>
        </div>
        <button
          type="button"
          ref={button}
          className="thread-tail-button"
          aria-label={`${action}, ${repliesLabel(item.reply_count)}`}
          aria-describedby={latest ? `${contextId} ${latestId}` : contextId}
          aria-expanded={open}
          onClick={toggle}
        />
      </div>
      <EventList events={item.raw_events} />
    </>
  );
};

/** A reply on a card: compact, two lines at most; media as its `previewText` (a phrase muted). */
const PreviewMessage: FC<{ message: MessageFields }> = ({ message }) => {
  const { text, phrase } = previewText(message);
  const media = message.media !== undefined || message.gallery !== undefined;
  // media as m.text: the thumbnail shows the type, no chip
  const shown = media ? { ...message, msgtype: "m.text", message_body: text } : message;
  return (
    <div className="preview" data-phrase={phrase || undefined}>
      <Message message={shown} variant="compact" maxLines={2} />
    </div>
  );
};

const hasThumb = (message: MessageFields) => message.media !== undefined || message.gallery !== undefined;

/**
 * The media of a reply as a small square at the end of its card, decorative (the card's text says
 * what it is): an image or a video's thumbnail cover-cropped (a video with a play mark), a sticker
 * contained without a frame, a gallery's first image or video with the number of items, and the
 * type icon for audio, files and anything not loaded.
 */
const ReplyThumb: FC<{ message: MessageFields }> = ({ message }) => {
  const sticker = message.msgtype === "m.sticker";
  const items = message.gallery;
  const media: MediaFields | undefined = items ? (split(items).visual[0] ?? items[0]) : message.media;
  return (
    <span className="reply-thumb" data-mediatype={media?.mediatype} data-sticker={sticker || undefined} aria-hidden="true">
      {media && <ThumbImage key={media.url} media={media} sticker={sticker} />}
      {items && items.length > 1 && <span className="thumb-count">{items.length}</span>}
    </span>
  );
};

/**
 * The picture of a thumbnail: of an image its thumbnail (else the image), of a video only its
 * thumbnail (never the video), of a sticker the image; the type icon while there is none (not
 * loaded, failed, audio, file). Asking for a URL starts its download in the widget.
 */
const ThumbImage: FC<{ media: MediaFields; sticker: boolean }> = ({ media, sticker }) => {
  const visual = media.mediatype === "m.image" || media.mediatype === "m.video";
  const which = sticker || (media.mediatype === "m.image" && media.thumbnail_url === undefined) ? "file" : "thumbnail";
  const url = useMediaUrl(visual ? media : { ...media, url: undefined, thumbnail_url: undefined }, which);
  const [failed, setFailed] = useState<string | undefined>(undefined);
  if (url !== undefined && failed !== url)
    return (
      <>
        <img src={url} alt="" decoding="async" onError={() => setFailed(url)} />
        {media.mediatype === "m.video" && (
          <span className="thumb-play">
            <MediaIcon name="play" size={12} />
          </span>
        )}
      </>
    );
  return (
    <span className="thumb-icon">
      <MediaIcon name={iconFor(media.mediatype)} size={20} />
    </span>
  );
};
