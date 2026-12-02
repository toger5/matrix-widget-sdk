/**
 * A thread in the extra panel (opened by the thread tail): the root in full, a "N replies" divider,
 * then every reply, oldest first, edits applied, each with its media (`MessageWithMedia`: images and
 * videos at most 280×240, a gallery 280 px wide, the caption as the body). All of it scrolls together (the root is the
 * thread's context, so it is never cut off), starts at the bottom and stays there while new replies
 * come in. The replies carry `data-morph`: the tail's stacked cards fly
 * into the newest of them (ExtraPanel.tsx).
 */
import "./ThreadPanel.css";

import { type FC, useLayoutEffect, useRef } from "react";

import type { ThreadTailItem } from "../timeline/viewModel";
import type { FrameMax } from "./timeline_item_views/MediaFrame";
import { MessageWithMedia } from "./timeline_item_views/MessageMedia";

/** Images and videos in the panel: a little smaller than in the timeline (360×320), the panel is narrow. */
const PANEL_MEDIA_MAX: FrameMax = { width: 280, height: 240 };

/** `1 reply`, `2 replies`. */
export const replies = (n: number) => `${n} ${n === 1 ? "reply" : "replies"}`;

export const ThreadPanel: FC<{ item: ThreadTailItem }> = ({ item }) => {
  const list = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const onScroll = () => {
    const el = list.current!;
    atBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 2;
  };
  useLayoutEffect(() => {
    const el = list.current!;
    if (atBottom.current) el.scrollTop = el.scrollHeight;
  }, [item.replies]);

  const hidden = item.reply_count - item.replies.length;
  return (
    <div className="thread-panel">
      <div className="thread-scroll" ref={list} onScroll={onScroll}>
        <div className="thread-root">
          <MessageWithMedia message={item.root} max={PANEL_MEDIA_MAX} />
        </div>
        <p className="thread-count">
          {replies(item.reply_count)}
          {hidden > 0 && <span className="thread-hidden"> · {hidden} not shown</span>}
        </p>
        <ol className="thread-replies" aria-label="Replies">
          {item.replies.map((reply) => (
            <li key={reply.event_id} className="reply" data-morph>
              <MessageWithMedia message={reply} max={PANEL_MEDIA_MAX} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
