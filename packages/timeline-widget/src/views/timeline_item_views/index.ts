/**
 * One component per kind of timeline item, each in its own file with its stories, each as simple
 * as possible: the item's data. A new kind in the view model needs a component here (the type
 * checker says so). See README.md.
 */
import type { FC } from "react";

import type { TimelineItem, TimelineItemKind } from "../../timeline/viewModel";
import { CallItemView } from "./CallItemView";
import { CallStartedItemView } from "./CallStartedItemView";
import { DateItemView } from "./DateItemView";
import { GalleryItemView } from "./GalleryItemView";
import { MediaItemView } from "./MediaItemView";
import { MessageItemView } from "./MessageItemView";
import { RawItemView } from "./RawItemView";
import { StickerItemView } from "./StickerItemView";
import { ThreadStartItemView } from "./ThreadStartItemView";
import { ThreadTailItemView } from "./ThreadTailItemView";

type ItemViews = { [K in TimelineItemKind]: FC<{ item: Extract<TimelineItem, { kind: K }> }> };

export const ITEM_VIEWS: ItemViews = {
  raw: RawItemView,
  message: MessageItemView,
  media: MediaItemView,
  gallery: GalleryItemView,
  sticker: StickerItemView,
  date: DateItemView,
  thread_start: ThreadStartItemView,
  thread_tail: ThreadTailItemView,
  call_started: CallStartedItemView,
  call: CallItemView,
};
