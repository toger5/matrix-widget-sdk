# Timeline widget

A widget that shows the room timeline, built on [matrix-widget-sdk](../../crates/matrix-widget-sdk)
(MSC4412) and React. It requests the capabilities to read `m.room.message` and MatrixRTC member events
(`m.rtc.member`, `org.matrix.msc4143.rtc.member`, and the legacy state event
`org.matrix.msc3401.call.member`) and stickers (`m.sticker`), and to download
files (`org.matrix.msc4039.download_file`; `src/capabilities.ts`), reads the host's timeline cache, receives live events, and shows them as a list. Scrolling up loads
older events: first from the cache, then by asking the host to paginate. `#status` shows how far
the start got (`loading`, `connected`, `ready`, `error: …`).

## Structure

| file | what |
|---|---|
| `src/timeline/source.ts` | The room's events, oldest first: `read_timeline` plus `forward_event`. `loadOlder` reads the page before the oldest event, or calls `paginate_timeline` when the cache has nothing older and reads on when `notify_timeline_update` reports the end of the pagination; a `reset` starts over with the newest page |
| `src/views/TimelineView.tsx` | The scrolled list: near the top (or too short to scroll) it calls `loadOlder`; it keeps the reader's position when older items are added and follows new ones at the bottom |
| `src/timeline/media.ts` | Media of media messages, gallery items (MSC4274) and stickers; `body` as caption (spec v1.10) |
| `src/timeline/mediaDownloads.ts` | `MediaDownloads`: the files of media, galleries and stickers through the widget API (`downloadFile`, MSC4039), encrypted ones decrypted here (AES-CTR, hash checked), as `blob:` URLs; App.tsx provides it to the views (`MediaUrlContext`) |
| `src/timeline/calls.ts` | MatrixRTC calls from member events: per slot, the time during which members are joined without a break (MSC4143 "Sessions") |
| `src/timeline/viewModel.ts` | `buildTimeline(events)`: the view model `{ timelineItems }`, a pure function (`viewModel.test.ts`) |
| `src/views/TimelineItemView.tsx` | A row of the list: the item's view, and a debug badge shown on hover: kind, number of raw events and the id of the event the item stands for (`eventIdOf`); clicking the kind copies the id (`copy.ts`) |
| `src/views/timeline_item_views/` | One React component per item kind (`ITEM_VIEWS`), each with its stories ([README](src/views/timeline_item_views/README.md)) |
| `src/views/EventList.tsx` | The expanded view of `thread_tail` and `call`: "N events" opens a list of every event of the item |

Every timeline item has a `kind` and `raw_events`, all events that have an impact on it:

| kind | is | `raw_events` |
|---|---|---|
| `message` | an `m.room.message`, its edits (`m.replace`) applied: `message_body`, `edited` (the message fields; of media and galleries also `media` / `gallery`, which thread roots and replies carry too; a sticker in a thread has them with `msgtype` `m.sticker`) | the message and its edits |
| `media` | an `m.image`, `m.video`, `m.audio` or `m.file` message, edits applied: the message fields and `media` (type, `url` or encrypted `file.url`, file name, caption, mimetype, size, dimensions, duration, thumbnail) | the message and its edits |
| `gallery` | an image collection ([MSC4274](https://github.com/matrix-org/matrix-spec-proposals/pull/4274), msgtype `m.gallery` / `dm.filament.gallery`), edits applied: `caption`, `items` (one `media` per `itemtypes` entry) | the message and its edits |
| `sticker` | an `m.sticker` event: `body` (its description), `media` | the event |
| `date` | a separator before the first item of every local day: `date` (`YYYY-MM-DD`) | none |
| `thread_start` | a message (or sticker) with thread replies (`m.thread`): the message fields, with its `media` / `gallery`, and `reply_count` | the root and its edits |
| `thread_tail` | where the thread's last reply was sent (moves down with every new reply, never above its `thread_start`): `reply_count`, `root`, `latest_reply`, `replies` (messages and stickers, each with its `media` / `gallery`), `participants`, `timestamp` of the last reply | the replies and their edits |
| `call_started` | where a call began, at its first loaded member event: `sender`, `slot_id`, `application` | that event |
| `call` | where the call's last member event was sent (moves down with every new one, never above its `call_started`): `state`, `started_at`, `ended_at`, `duration_ms`, `participants` (everyone), `active_participants` (joined now; the tile shows them while the call has no end, everyone once it ended), `active_users` / `active_devices` (joined now; 0 once ended), `total_users` / `total_devices` (what the call had) | all member events of the call |
| `raw` | every event the view model has no kind for (yet) | the event |

A member is identified like an entry of MSC4354's ephemeral map: sender, event type and member id
(`sticky_key`), so two users with the same member id are two members. A member counts with one pair:
its first join and the first leave after it (updates in between stay part of the call). Its other
events are ignored and show as `raw`: a second leave, a leave older than the join, a join after the
leave. Without a loaded join, its first leave is a loose end. A device is `member.device_id` when the events name it, otherwise one membership (a device that
rejoins with a new member id then counts twice in `total_devices`). A call is `finished` when every
join has its leave, `ongoing` while members are still joined (no
`ended_at` or `duration_ms`; the view counts up from `started_at`), and `loading` when a member leaves
whose join is not loaded: the call started before the oldest loaded event. Whether the slot is open
(`m.rtc.slot`) and the end of a membership by its sticky duration are not taken into account yet.

Legacy member events (`org.matrix.msc3401.call.member`, Element Call before MSC4143) make the same
items. They are state events, one per device: the state key is the member, a content with
`application`, `call_id`, `device_id`, … a join, an empty content a leave. Their slot is
`<application>#<call_id>`, with `ROOM` for an empty `call_id`, so a room call meets MSC4143 members
of `m.call#ROOM` in one call. A device reuses its state key, so a join after a leave is a new
membership. The older form with every device of a user in one event (`memberships`) stays `raw`.

A relation whose target is not loaded is ignored: the event stays an item of its own. A new kind is
a type in `viewModel.ts`, a step in `buildTimeline`, and a view with stories in
`src/views/timeline_item_views/`.

## Running

```sh
npm run wasm        # once, from the repository root (needs wasm-pack)
npm install         # from the repository root
npm run dev:host -w @matrix-widget-tools/timeline-widget # the widget (5176) and the widget host (5173), opens the widget in the host
npm run dev -w @matrix-widget-tools/timeline-widget      # only the widget, http://localhost:5176/
npm run host -w @matrix-widget-tools/timeline-widget     # only the widget host, opened with the URL below
npm run build -w @matrix-widget-tools/timeline-widget    # static build in dist/
```

The widget only works when embedded by a widget host. `dev:host` and `host` open it in the host's
DevBackend through URL parameters (see the widget host's README), the same as opening this URL with
the host's dev server running (`npm run dev -w @matrix-widget-tools/widget-host`):

```
http://localhost:5173/?autoload=1&autoApprove=1&event={"type":"m.widget","state_key":"timeline","content":{"name":"Timeline widget","url":"http://localhost:5176/","uses_widget_api":true}}
```

| parameter | meaning |
|---|---|
| `log=<level>` | What matrix-widget-sdk writes to the console: `off`, `error`, `warn` (default), `info`, `debug`, `trace`. `logFilter=<spec>` adds `RUST_LOG`-style overrides per module. |

## Storybook

```sh
npm run storybook -w @matrix-widget-tools/timeline-widget        # http://localhost:6007
npm run build-storybook -w @matrix-widget-tools/timeline-widget  # static build in storybook-static/
```

Every item view has its stories ("Timeline items/<kind>"), made from events by the real view model.
See [the item views' README](src/views/timeline_item_views/README.md).

## Tests

`npm test -w @matrix-widget-tools/timeline-widget` runs the unit tests of the view model (vitest).

`npm run e2e -w @matrix-widget-tools/timeline-widget` starts the widget host (5173) and this widget
(5176), or reuses running ones, and opens the widget in the host's DevBackend (`e2e/host.ts`).
`e2e/load.spec.ts` checks that it loads; `e2e/timeline.spec.ts` sends a message, an edit and thread
replies (one an image) through the host (`roomTools/sendEvent`) and checks the items the widget shows and the thread panel;
`e2e/calls.spec.ts` sends member events and follows the call from `ongoing` to `finished`;
`e2e/media.spec.ts` sends an image of the DevBackend's demo media and checks it is downloaded (`download_file`) and shown;
`e2e/media.spec.ts` sends a sticker, an image and a gallery and checks their items;
`e2e/pagination.spec.ts` starts on a room with 120 messages (`window.widgetHost.populate`), scrolls up
through the cache into a pagination and resolves it (`mock/resolvePagination`, the DevBackend's
"Resolve").
