import { type FC, useCallback, useMemo, useSyncExternalStore } from "react";

import type { MediaDownloads } from "./timeline/mediaDownloads";
import type { TimelineSource } from "./timeline/source";
import { buildTimeline } from "./timeline/viewModel";
import { MediaUrlContext, type ResolveMediaUrl } from "./views/timeline_item_views/MediaUrlContext";
import { TimelineView } from "./views/TimelineView";

export const App: FC<{ source: TimelineSource; media: MediaDownloads }> = ({ source, media }) => {
  const { events, pagination, atStart, error } = useSyncExternalStore(source.subscribe, source.snapshot);
  const vm = useMemo(() => buildTimeline(events), [events]);
  // a new resolver with every finished download, so the media views ask again
  const downloaded = useSyncExternalStore(media.subscribe, media.snapshot);
  const resolveMedia = useCallback<ResolveMediaUrl>((mxc, hints) => media.url(mxc, hints), [media, downloaded]);
  return (
    <MediaUrlContext.Provider value={resolveMedia}>
      <TimelineView vm={vm} pagination={{ status: pagination, atStart, error }} onNearTop={source.loadOlder} />
    </MediaUrlContext.Provider>
  );
};
