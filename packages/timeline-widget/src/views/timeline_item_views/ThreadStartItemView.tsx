import "./ThreadStartItemView.css";

import { type FC, useRef } from "react";

import type { ThreadStartItem, ThreadTailItem } from "../../timeline/viewModel";
import { useExtraPanel } from "../ExtraPanel";
import { replies as repliesLabel, ThreadPanel } from "../ThreadPanel";
import { MessageWithMedia } from "./MessageMedia";

/**
 * The extra panel's key of a thread: the key of its `thread_tail` item (`viewModel.ts`), which the
 * panel re-reads on every change. Opening by it shows the same panel as clicking the tail's stack.
 * TODO: import a `threadTailKey(rootId)` from viewModel.ts once it exports one (this copies its format).
 */
const threadPanelKey = (rootId: string) => `thread_tail:${rootId}`;

/** A thread (two speech bubbles), the same glyph as the thread tail's context line. */
const ThreadGlyph: FC = () => (
  <svg className="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" />
    <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" />
  </svg>
);

/**
 * The root message of a thread, at its place in the timeline: the message as any other, with its
 * media like a media, gallery or sticker item (`MessageWithMedia`), then one quiet hint under its body: a thread glyph, "N replies" and a chevron, as a small pill that
 * opens the thread in the extra panel (`ThreadPanel`, the same view the thread tail opens; a second
 * click closes it). A thin line from the avatar curls into the pill and ties it to the root.
 *
 * The replies themselves (who, the latest one) are on the thread tail; this item only has the count.
 */
export const ThreadStartItemView: FC<{ item: ThreadStartItem }> = ({ item }) => {
  const panel = useExtraPanel();
  const button = useRef<HTMLButtonElement>(null);
  const key = threadPanelKey(item.event_id);
  const open = panel.openKey === key;
  const count = repliesLabel(item.reply_count);

  const toggle = () => {
    if (open) panel.close();
    else panel.open({ itemKey: key, title: "Thread", render: (i) => <ThreadPanel item={i as ThreadTailItem} />, origin: button.current! });
  };

  return (
    <div className="thread-start" data-open={open || undefined}>
      <MessageWithMedia message={item} />
      <span className="thread-link" aria-hidden="true" />
      <button type="button" ref={button} className="thread-hint" aria-label={`${count}, ${open ? "hide" : "view"} thread`} aria-expanded={open} onClick={toggle}>
        <ThreadGlyph />
        <span className="replies">{count}</span>
        <svg className="chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      </button>
    </div>
  );
};
