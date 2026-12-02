# Timeline item views

One React component per kind of timeline item (`TimelineItemKind` in `src/timeline/viewModel.ts`),
each in its own file, each with its stories. `index.ts` maps every kind to its view (`ITEM_VIEWS`);
`../TimelineItemView.tsx` draws a row of the list: the kind, the number of raw events, and the view.

| kind | view | stories |
|---|---|---|
| `raw` | `RawItemView.tsx` (+ `.css`) | unknown type, message without body, reaction, long type and sender, with related events, expanded, in context |
| `message` | `MessageItemView.tsx` (+ `.css`; the look is `Message.css`) | plain, edited, long body, multi-line, long URL, long name, emote, notice, location, empty body, compact, compact clamped, conversation |
| `media` | `MediaItemView.tsx` (+ `.css`, `.test.ts`; a `Message` with the media as its attachment (`MediaAttachment`) and the caption as its body (`MessageWithMedia`), in DOM = reading order; no body line without a caption, "(edited)" then on the header line) | image, image portrait, image with caption, image loaded, image without dimensions, panorama, small image, small image loaded, video, video poster, audio, audio loaded, file, file loaded, encrypted file, encrypted image, long file name, edited caption, in context |
| `gallery` | `GalleryItemView.tsx` (+ `.css`; laid out like `media`: a `Message` with the media as its attachment (`GalleryMedia`, exported) and the caption as its body, then every item folded (`.gallery-details`, `.gallery-items`: name, type · mimetype · dimensions · duration · size, its caption, the `mxc://` URI). The images and videos are one grid of `MediaFrame`s at most 360 px wide (`.gallery-grid[data-count]`, tiles `.gallery-tile`): 1 like a media message, 2 side by side, 3 one big and two stacked, 4+ 2×2 with a "+N" button on the fourth tile (`.gallery-more`) that shows every tile in two columns ("Show less" `.gallery-less` at the end of the row below collapses it); an item's own caption is a chip on its tile (`.gallery-tile-caption`; only read on tiles under 120 px); a video tile in a grid of several never downloads or plays the video, only its thumbnail (a poster); audio, files and unknown itemtypes are `MediaCard`s below it, in item order. e2e: `e2e/gallery.spec.ts`) | two images, three images, three images with captions, four images, seven images ("+3"), seven images and file, one image, mixed, only files, unstable without caption, encrypted, no info and long names, edited caption, edited without caption, empty gallery, loaded, in conversation |
| `sticker` | `StickerItemView.tsx` (+ `.css`; a `Message` with the sticker as its attachment (`StickerImage`, exported, root `.sticker-media`) and no body: no frame, `stickerBox` of `info.w`/`info.h` (the intended display size; ratio clamped to 1:3–3:1, long side 64–160 px; unknown: the loaded image's natural size, else a 120 px square), never growing with the pane. Loaded: the bare image (transparent parts on the timeline, contained, never cropped), alt = description; the original, its thumbnail only when there is no original or it failed to load (each ask starts a download). Not loaded: a soft `--surface` tile with the image icon and a lock when encrypted (MediaFrame's chip look, 14 px on a 24 px disc), one `role="img"` ("Sticker: Party parrot, encrypted, not loaded"), the description as a muted 2-line caption below; every detail and the `mxc://` URI in the title (`mediaTitle`). No focus stop. Animated stickers keep playing under reduced motion (no cheap pause without a canvas)) | default, loaded, loaded wide, without info, without info loaded, long description, encrypted, odd sizes, odd sizes loaded, in context |
| `date` | `DateItemView.tsx` (+ `.css`; `dayLabel`: Today / Yesterday / weekday / date, in the reader's locale, the whole date as tooltip and for screen readers; re-read at midnight and when the page is visible again; `now` and `locale` props for the stories) | today, yesterday, this week, a week ago, older, other year, just after midnight, future, German, in context |
| `thread_start` | `ThreadStartItemView.tsx` (+ `.css`; the root as a default `Message` with its media like a `media`, `gallery` or `sticker` item (`MessageWithMedia`), then one small pill under the body column: thread glyph, "N replies" (`ThreadPanel.replies`, the same label as the tail and the panel), chevron; a thin line curls from the avatar into it. The pill opens the thread in the extra panel by the tail's key (`thread_tail:<root id>`), so it shows the same `ThreadPanel` as the tail's stack; a second click closes it; `data-open` and `aria-expanded` while it is open) | one reply, many replies, lots of replies, edited root, long root, in context, thread open narrow (drawer), thread open wide (split), tail right below, image root, image root loaded, gallery root, file root, edited image root, sticker root, media thread open narrow, media thread in context |
| `thread_tail` | `ThreadTailItemView.tsx` (+ `.css`; a context line naming the thread (a thread glyph in the avatar column, "Thread · <root's sender>: <root's body>" on one line), the latest reply as a compact card on a stack (media: `previewText` as the text, i.e. the caption, else "sent an image" / "sent 3 images" / "sent a sticker" (muted) or the file name, the context line quotes a media root the same way; a 40 px square thumbnail at the card's end (`ReplyThumb`, decorative: an image's thumbnail, a video's thumbnail with a play mark (never the video), a sticker contained, a gallery's first picture with the count, else the type icon)), one card behind per earlier reply up to two, then repliers' avatars (3, then +N), "N replies" and "View thread"; one covering button opens the thread in the extra panel (`../ExtraPanel.tsx`, `../ThreadPanel.tsx`: bottom drawer below 640 px of width, right column above; the panel shows the root in full, a "N replies" divider and every reply, all scrolling together, each with its media (`MessageWithMedia`, images and videos at most 280×240, a gallery 280 px wide)) and the cards fly into its list (View Transitions); "N events" below is the debug list) | default, one reply, many replies, edited latest reply, long name and body, expanded events, panel open narrow (drawer), panel open wide (split), in timeline (click to see the animation), two threads (two tails one after the other), long root open (the root in full in the panel), image latest reply, image latest reply placeholder, file latest reply, gallery latest reply, video latest reply, sticker latest reply, media thread, media panel open narrow / wide (every kind of media, some loaded), media panel placeholders. Their media thread is `threadMediaFixtures.tsx` |
| `call_started` | `CallStartedItemView.tsx` (+ `.css`; one line: handset, avatar, name, "started a call", time, then the slot as faint detail, dropped whole when it does not fit) | default, without slot, other application, slot without application, long names, in timeline |
| `call` | `CallItemView.tsx` (+ `.css`): a card with the state (live pill / ended), the duration, who is in it (avatar stack, "+N"), the counts, users joined over time (`occupancy`) as a graph behind it, and a hang up button while it has no end (`onHangup`, a no-op without it) | finished, ongoing, loading, loading ongoing, two devices, many participants, long call, short solo, expanded, in timeline |

Shared: `Message.tsx` (+ `.css`, `.test.ts`: avatar, name, time, body, "(edited)"; also media, gallery and sticker items, thread roots and replies; props `variant` `"default"` or `"compact"` (small avatar on the header line, smaller body), `maxLines` (clamps the body) and `attachment` (media between the header and the body, `.attachment`, DOM order header → attachment → body; with it no msgtype chip, the body is the caption and left out when empty, "(edited)" then on the header line); block content, so never inside a `<button>` (use a covering sibling button), and rows showing it use `padding-top: var(--sp-3)`), the media pieces (below), `format.ts` (time, duration, counts, bytes), `useNow.ts` (a clock for ongoing calls). The expanded list of a thread tail or a
call is `../EventList.tsx`.

Shared media (media, gallery, sticker, media in threads). The widget downloads files through the widget API
(`src/timeline/mediaDownloads.ts`), so every piece has a placeholder (not loaded yet, or the
download failed) and a loaded state:
- `MediaUrlContext.ts`: `MediaUrlContext` (a `ResolveMediaUrl`, `(mxc, hints) → URL | undefined`; the
  widget provides `MediaDownloads.url`, the default resolves nothing), `useMediaUrl(media, "file" |
  "thumbnail")` (takes the `MediaFields`, so an encrypted file comes with its key),
  `NOT_LOADABLE` (why a control is unavailable). Stories
  provide `data:` URLs with `MediaUrls` (fixtures: `imageUrl(w, h, hue)`, `silentWav(ms)`, `fileUrl(text)`).
- `MediaFrame.tsx` (+ `.css`): an image or video in a rounded frame sized from its dimensions
  (`frameSize(media, max, loaded)`: ratio clamped to 0.5–2.4, width up to `max`, default 360×320,
  at least 160 for a placeholder, a loaded image at most its natural width; never wider than the column). Placeholder: type icon, name, size, lock chip, video play badge and
  duration chip; one `role="img"` named by `mediaLabel`. Loaded: `<img>` / `<video controls>`; a video with only its
  thumbnail is a `poster`. Props `media`, `max`, `fill` (fills its parent: gallery tiles), `details`
  (`"full"` or `"icon"`: stickers, small tiles), `bare` (no background or ring once loaded:
  stickers), `alt` (default caption, else file name; pass the file name when the caption is shown beside it). Root `.media-frame[data-mediatype][data-state][data-mxc]`.
- `MediaCard.tsx` (+ `.css`): audio (play button, name, duration · size) or a file (tile, name,
  size · format, download), one line, at most 360 px. Without a URL a control is `aria-disabled` (focusable, inert, its
  description says why). Root
  `.media-card[data-mediatype][data-mxc]`; `.media-button` is the round icon button.
- `MediaAttachment.tsx`: a frame for `m.image` / `m.video` (`alt` and `max` passed on), a card otherwise.
- `MessageMedia.tsx`: a message's media wherever it is shown, by its `MessageFields` (`media`, `gallery`, a
  sticker's image): `messageAttachment` (`MediaAttachment`, `GalleryMedia` or `StickerImage`),
  `MessageWithMedia` (a `Message` with it as attachment and the caption as body; `max` for the
  frames), `previewText` (one line for small previews: caption, else "sent an image" …, else the
  file name).
- `MediaSummary.tsx` (+ `.css`): the metadata line (`fields`: `lock`, `duration`, `size` by
  default; also `name`, `format`, `mimetype`, `dimensions`), every detail and the `mxc://` URI in
  its title; `FileName` (names over 24 characters: middle ellipsis keeping `fileNameTail`, the
  extension plus a short last word; read and copied as one name), `mediaTitle`, `mediaLabel`
  (type, name, duration, size, …), `fileFormat`. `MediaSummary.css` also has `.visually-hidden`.
- `MediaIcons.tsx`: `MediaIcon` (`image`, `video`, `audio`, `file`, `lock`, `play`, `pause`,
  `download`; inline SVG in `currentColor`), `iconFor(mediatype)`, `typeName(mediatype)`.

## Rules

- A view only shows its item: no state beyond what it needs to draw (the call's clock), no data
  from elsewhere. Everything it shows is in the item (the view model computes it).
- Styles: each view has its own CSS file next to it (`<Kind>ItemView.css`, shared pieces like
  `Message.css`), scoped under `.item[data-kind="<kind>"]` or the view's root class, and uses only
  the tokens of `src/styles.css` (type scale, spacing, radii, colours for light and dark, motion,
  which is off with reduced motion). `styles.css` holds the tokens, the row frame and the avatar.
- Keep the class per field that the e2e specs use (`.sender`, `.time`, `.body`, `.state`, …).
- A new kind: its type in the view model, a view here, its entry in `ITEM_VIEWS` (the type checker
  asks for it), a stories file and a row in the table above.

## Stories

`npm run storybook -w @matrix-widget-tools/timeline-widget` (http://localhost:6007), or
`npm run build-storybook` for a static build in `storybook-static/`.

The items of the stories are made from events by the real view model (`fixtures.tsx`: event helpers
and `itemOf(kind, events)`), so a story shows what the widget shows for those events. `ItemStory`
draws the item as a row of the list. The `Ongoing` call starts 5 minutes before the story loads, so
its duration counts up; every other story uses fixed times (27 November 2026, 14:00 local time).
