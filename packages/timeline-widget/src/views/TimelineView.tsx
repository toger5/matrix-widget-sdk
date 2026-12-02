/**
 * The timeline as a scrolled list, newest at the bottom. Scrolling near the top asks for older
 * events (`onNearTop`), and so does a list too short to scroll. When items are added above, the
 * list keeps the reader's position; at the bottom it follows new items. It keeps it as well when the
 * list changes size (the extra panel opens as a column next to it, the widget is resized).
 *
 * Item views can open an extra panel next to the list (`ExtraPanelLayout`, `useExtraPanel`).
 */
import { type FC, useEffect, useLayoutEffect, useRef } from "react";

import type { PaginationStatus } from "../timeline/source";
import type { TimelineViewModel } from "../timeline/viewModel";
import { ExtraPanelLayout } from "./ExtraPanel";
import { TimelineItemView } from "./TimelineItemView";

/** How close to the top (px) scrolling asks for older events. */
const NEAR_TOP = 200;

export interface TimelinePagination {
  status: PaginationStatus;
  atStart: boolean;
  error?: string;
}

export const TimelineView: FC<{ vm: TimelineViewModel; pagination: TimelinePagination; onNearTop: () => void }> = ({ vm, pagination, onNearTop }) => {
  const scroller = useRef<HTMLDivElement>(null);
  /** Distance from the bottom before the last change, kept up to date by scrolling. */
  const fromBottom = useRef(0);

  const onScroll = () => {
    const el = scroller.current!;
    fromBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop;
    if (el.scrollTop < NEAR_TOP) onNearTop();
  };

  useLayoutEffect(() => {
    const el = scroller.current!;
    // the same distance from the bottom: still at the bottom, or still at the same item when older ones were added above
    el.scrollTop = el.scrollHeight - el.clientHeight - fromBottom.current;
    if (el.scrollTop < NEAR_TOP && !pagination.error) onNearTop();
  });

  // Sizes that change without a render. The scroller got another size (the extra panel opened or
  // closed as a column, the widget was resized): the items reflowed, keep the distance from the
  // bottom. Only the content changed (an "N events" list opened, media loaded): at the bottom, stay
  // there; above it, keep what the reader looks at in place and take the new distance as the one to keep.
  useEffect(() => {
    const el = scroller.current!;
    let [width, height] = [el.clientWidth, el.clientHeight];
    const observer = new ResizeObserver(() => {
      const resized = el.clientWidth !== width || el.clientHeight !== height;
      [width, height] = [el.clientWidth, el.clientHeight];
      if (resized || fromBottom.current < 2) el.scrollTop = el.scrollHeight - el.clientHeight - fromBottom.current;
      else fromBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop;
    });
    observer.observe(el);
    observer.observe(el.querySelector(".timeline")!);
    return () => observer.disconnect();
  }, []);

  return (
    <ExtraPanelLayout items={vm.timelineItems}>
      <div className="scroller" ref={scroller} onScroll={onScroll}>
        <PaginationState pagination={pagination} />
        <ol className="timeline" aria-label="Timeline">
          {vm.timelineItems.map((item) => (
            <TimelineItemView key={item.key} item={item} />
          ))}
        </ol>
      </div>
    </ExtraPanelLayout>
  );
};

/** What is above the oldest item. */
const PaginationState: FC<{ pagination: TimelinePagination }> = ({ pagination }) => {
  const [status, text] = pagination.error
    ? ["error", `Could not load older events: ${pagination.error}`]
    : pagination.atStart
      ? ["start", "Start of the room"]
      : pagination.status === "paginating"
        ? ["paginating", "Loading older events…"]
        : ["idle", "Scroll up for older events"];
  return (
    <p className="pagination" data-status={status}>
      {text}
    </p>
  );
};
