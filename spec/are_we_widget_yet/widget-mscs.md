# Widget MSC overview

Every Matrix spec proposal (MSC) about widgets, published or not, grouped by the feature it
provides. This file is the source of the "are we widget yet" page: `node spec/are_we_widget_yet/overview.mjs`
turns it into `widget-mscs.html` next to it ([README](README.md): how to build, update and where it is hosted).

<!-- The format below is parsed by overview.mjs. Keep it:
  ## Area                      a group of features
  ### `feature_name`           snake case; MSCs that provide the same ability share one feature
  one line                     what the feature is
  #### MSC1234: Title          one entry per MSC. Unpublished: "MSCXXXX: Title".
  - **description:**           3 to 10 words
  - **state:**                 open | draft | legacy | merged | closed | unpublished | missing  (+ free text after " - ")
                               The state belongs to the MSC: the same in every feature it appears in.
                               MSCXXXX is always unpublished or missing.
                               legacy: an open or draft MSC still written in the legacy format; say
                               which in the note ("legacy - open upstream").
  - **priority:**              high | medium | low. Belongs to the MSC, like the state. The page
                               lists the MSCs grouped by it.
  - **updated:**               YYYY-MM, last activity upstream (every MSC with a number)
  - **capabilities:**          capability strings in backticks, or "none"
  - **implementations:**       comma separated, or "none"; each with an optional "(note)". Names:
                               this repo, compat wrapper, matrix-widget-api, Element Web,
                               matrix-rust-sdk, Element Call
  - **plan:**                  continue | replace | remove | undecided  (+ free text after " - ")
                               The plan belongs to the entry: what happens to this MSC's part in
                               this feature. At most one "continue" per feature: the winner.
  - **link:**                  URL, or repository path (for "missing": where the feature is documented)
  - **patches:**               (optional) pending changes: repository paths in backticks
  - **depends on:**            (optional) other MSCs
  - **next:**                  (optional) who does what next
-->

- **states read:** 2026-12-08

## How to read this

- **state**: `open`, `draft`, `merged`, `closed` are the state of the pull request (for MSC1236:
  the issue) in [matrix-spec-proposals](https://github.com/matrix-org/matrix-spec-proposals) on
  the "states read" date above.
  `legacy`: open (or a draft) upstream, but the text still uses the legacy capability strings and
  the `fromWidget` / `toWidget` action format. It has to be rewritten on MSC4412 before it can
  continue.
  `unpublished`: a draft that exists only in this repository (`spec/patch/new/`). `missing`: the
  feature is implemented but there is no proposal text for it.
- **priority**: what to work on first. `high`: the core, without which there is no specced MVP
  (the widget event, the base API, the webview permissions). `medium`: needed by the widgets in use
  today (Element Call above all). `low`: can wait, or the MSC is on its way out.
- **plan**: `continue` (meant to reach the spec), `replace` (another MSC of the same feature takes
  over), `remove` (the feature is dropped), `undecided` (no decision recorded in this repository).
- **capabilities**: in the MSC4412 format where this repository implements the feature (`…` is the
  namespace of the action: the MSC's unstable prefix, later `m`), otherwise as the MSC writes them.
- **implementations**: `this repo` is matrix-widget-tools-sdk (driver, widget SDK, test host),
  `compat wrapper` its `packages/widget-compat-wrapper` for legacy widgets, `matrix-widget-api` the
  [JS library](https://github.com/matrix-org/matrix-widget-api) (1.20.0) used by Element Web.
- Widgets are not in the Matrix spec at all; a merged MSC here still waits for its spec PR.

## Foundation

### `widget_definition`

How a widget is stored in a room and loaded by a client.

#### MSC4411: Widget State Event

- **description:** The `m.widget` state event, rendering, webview defaults
- **state:** draft
- **priority:** high
- **updated:** 2026-11
- **capabilities:** none
- **implementations:** this repo
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4411
- **patches:** `spec/patch/msc4411/strict-webview-defaults.md`

#### MSC4541: Widget state

- **description:** Alternative definition of the widget state event
- **state:** open
- **priority:** medium
- **updated:** 2026-09
- **capabilities:** none
- **implementations:** none
- **plan:** undecided - competes with MSC4411; only one of the two can land
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4541

#### MSC1236: Matrix Widget API v2

- **description:** Original widget event `im.vector.modular.widgets` with URL templates
- **state:** open - tracked as issue #3803, never merged
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - by MSC4411; legacy widgets keep running behind the compat wrapper
- **link:** https://github.com/matrix-org/matrix-spec-proposals/issues/3803

#### MSC2764: Widgets, the spec

- **description:** Attempt to write the whole widget spec at once
- **state:** closed
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** none
- **plan:** replace - by MSC4411 and MSC4412
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2764

#### MSC1958: Widget architecture changes

- **description:** Early restructuring of widget events, obsolete
- **state:** closed
- **priority:** low
- **updated:** 2024-05
- **capabilities:** none
- **implementations:** none
- **plan:** remove
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/1958

#### MSC2872: Move the widget title to the top level of the definition

- **description:** Widget title outside of `data`
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** none
- **plan:** replace - MSC4411 has a top level `name`
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2872

#### MSC2765: Widget avatars

- **description:** `avatar_url` on the widget definition
- **state:** merged - no spec PR
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, this repo
- **plan:** replace - `avatar_url` is part of MSC4411
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2765

### `widget_api_base`

The message envelope, transport, errors and action naming between widget and client.

#### MSC4412: Widget Base postMessage API

- **description:** Envelope, action naming, errors, transport, core actions
- **state:** open
- **priority:** high
- **updated:** 2026-11
- **capabilities:** none - the core actions need none
- **implementations:** this repo
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4412
- **patches:** `spec/patch/msc4412/grants-belong-to-the-widget.md`

#### MSC1236: Matrix Widget API v2

- **description:** Original `fromWidget` / `toWidget` postMessage API with versions
- **state:** open - tracked as issue #3803, never merged
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - by MSC4412; the compat wrapper translates
- **link:** https://github.com/matrix-org/matrix-spec-proposals/issues/3803

#### MSC2813: Widget API error handling and validation

- **description:** Error responses and request validation for the legacy API
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** matrix-widget-api (partly)
- **plan:** replace - MSC4412 defines errors and codes
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2813

#### MSC3009: Websocket transport for client <--> widget communications

- **description:** Widget API over a websocket instead of postMessage
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** none
- **plan:** undecided
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3009

### `capability_negotiation`

How a widget asks for capabilities and learns which it holds.

#### MSC4412: Widget Base postMessage API

- **description:** Capability format, widget-initiated requests, full-list updates
- **state:** open
- **priority:** high
- **updated:** 2026-11
- **capabilities:** none - `request_capabilities` and `update_capabilities` are core actions
- **implementations:** this repo
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4412
- **patches:** `spec/patch/msc4412/merge-capability-requests.md`, `spec/patch/msc4412/capability-lifetimes.md`, `spec/patch/msc4412/capability-sources.md`, `docs/spec-appendix/capability-naming-proposal.md`

#### MSC2974: Widgets: Capabilities re-exchange

- **description:** Widget asks for more capabilities after start
- **state:** open
- **priority:** low
- **updated:** 2026-11
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, compat wrapper
- **plan:** replace - `request_capabilities` of MSC4412 can be sent at any time
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2974

#### MSC2871: Give widgets an indication of which capabilities they were approved for

- **description:** `notify_capabilities` with the approved list
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - by `update_capabilities` of MSC4412
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2871

#### MSC3008: Scoped access for widgets

- **description:** Capabilities limited to rooms and scopes
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** none
- **plan:** undecided - this repository follows "one widget, one room" instead
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3008

### `webview_permissions`

Which browser permissions (iframe `sandbox` and `allow`) a widget gets.

#### MSCXXXX: Webview capabilities for widgets

- **description:** Browser permissions requested as capabilities, strict default
- **state:** unpublished
- **priority:** high
- **capabilities:** `webview:…sandbox:<token>`, `webview:…allow:<feature>`
- **implementations:** this repo, compat wrapper
- **plan:** continue
- **link:** spec/patch/new/webview-capabilities.md
- **depends on:** MSC4411, MSC4412

#### MSC4411: Widget State Event

- **description:** One fixed default `sandbox` / `allow` set for all widgets
- **state:** draft
- **priority:** high
- **updated:** 2026-11
- **capabilities:** none
- **implementations:** Element Web (its own fixed set)
- **plan:** replace - the patch makes the default strict; more only via webview capabilities
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4411
- **patches:** `spec/patch/msc4411/strict-webview-defaults.md`

### `widget_trust`

When a client loads a widget without asking the user.

#### MSC3144: Allow Widgets By Default in Private Rooms

- **description:** Skip the load prompt in private rooms
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** none
- **plan:** undecided
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3144

## Room events

### `send_receive_events`

Sending events into the widget's room and being told about new events and state.

#### MSC2762: Allowing widgets to send/receive events

- **description:** Send events, receive live events and room state
- **state:** legacy - open upstream
- **priority:** medium
- **updated:** 2026-02
- **capabilities:** `widget:…send_event.timeline:<type>`, `widget:…send_event.state:<type>`, `host:…forward_event.timeline:<type>`, `host:…forward_event.state:<type>`, `host:…update_state:<type>`
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, this repo (as `org.matrix.mscXXXX`), compat wrapper
- **plan:** continue - needs a rewrite on MSC4412: renamed host actions, one room, no `timeline:<room>` capability
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2762

### `timeline_reading`

Reading events that happened before the widget was loaded.

#### MSCXXXX: Reading the room timeline from the client's cache

- **description:** Read and paginate the client's cached timeline
- **state:** unpublished
- **priority:** medium
- **capabilities:** `widget:…read_timeline:<type>`, `widget:…paginate_timeline`, `host:…notify_timeline_update`
- **implementations:** this repo, compat wrapper
- **plan:** continue
- **link:** spec/patch/new/timeline-reading.md
- **depends on:** MSC4412

#### MSC2876: Allowing widgets to read events in a room

- **description:** `read_events` request for past events and state
- **state:** closed - obsolete
- **priority:** low
- **updated:** 2021-05
- **capabilities:** `org.matrix.msc2762.receive.event:<type>`, `org.matrix.msc2762.receive.state_event:<type>`
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - by the timeline reading draft; state comes with `update_state`
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2876

### `event_relations`

Reading the events related to an event (reactions, edits, threads).

#### MSC3869: Read event relations with the Widget API

- **description:** Paginated read of an event's relations
- **state:** legacy - open upstream
- **priority:** low
- **updated:** 2022-11
- **capabilities:** `widget:…read_relations:<type>`
- **implementations:** matrix-widget-api, Element Web, this repo
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3869

### `delayed_events`

Events the server sends later unless the widget restarts or cancels them.

#### MSC4157: Delayed Events (widget api)

- **description:** Send delayed events, restart, cancel or send them
- **state:** legacy - draft upstream
- **priority:** medium
- **updated:** 2026-10
- **capabilities:** `widget:…send_event.delayed`, `widget:…update_delayed_event`
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, this repo, Element Call (widget)
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4157
- **depends on:** MSC4140, MSC2762

### `sticky_events`

Events that are delivered to everyone in the room for a limited time.

#### MSC4407: Sticky Events (widget-api)

- **description:** Send and receive sticky events
- **state:** legacy - open upstream
- **priority:** medium
- **updated:** 2026-01
- **capabilities:** `widget:…send_event.sticky`, `host:…forward_event.sticky`
- **implementations:** matrix-widget-api, this repo (sending only), Element Call (widget)
- **plan:** continue - receiving waits for the shape of MSC4354
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4407
- **depends on:** MSC4354, MSC2762

### `to_device_messages`

Sending and receiving to-device messages.

#### MSC3819: Allowing widgets to send/receive to-device messages

- **description:** Send to-device messages, receive them by type
- **state:** legacy - open upstream
- **priority:** medium
- **updated:** 2026-02
- **capabilities:** `widget:…send_to_device:<type>`, `host:…forward_to_device:<type>`
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, this repo (as `org.matrix.mscXXXX`), Element Call (widget)
- **plan:** continue - host action renamed to `forward_to_device`
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3819

### `room_account_data`

Reading the user's account data of the room.

#### MSC3751: Allowing widgets to read account data

- **description:** Read account data through the widget API
- **state:** closed - abandoned
- **priority:** low
- **updated:** 2026-12
- **capabilities:** none
- **implementations:** none
- **plan:** remove - abandoned upstream; the action in use (below) has no MSC
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3751

#### MSCXXXX: Read room account data (com.beeper)

- **description:** `com.beeper.read_room_account_data`, implemented without an MSC
- **state:** missing
- **priority:** low
- **capabilities:** `widget:com.beeper.read_room_account_data:<type>`
- **implementations:** matrix-widget-api, this repo
- **plan:** undecided - needs an MSC or removal
- **link:** docs/parity.md

### `create_rooms`

Creating rooms on behalf of the user.

#### MSC3817: Allow widgets to create rooms

- **description:** Widget action that creates a room
- **state:** open
- **priority:** low
- **updated:** 2022-08
- **capabilities:** `org.matrix.msc3817.create_room`
- **implementations:** none
- **plan:** undecided - conflicts with "one widget, one room"
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3817

## Identity and context

### `openid`

Proving to the widget's own server who the user is.

#### MSCXXXX: OpenID tokens for widgets as a capability

- **description:** OpenID token behind a single-use capability
- **state:** unpublished
- **priority:** medium
- **capabilities:** `widget:…get_openid`
- **implementations:** this repo, compat wrapper
- **plan:** continue
- **link:** spec/patch/new/openid-capability.md
- **patches:** `spec/patch/msc4412/capability-lifetimes.md`
- **depends on:** MSC4412

#### MSC1960: OpenID information exchange with widgets

- **description:** `get_openid` with a per-request prompt and late answer
- **state:** merged - no spec PR
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - by the OpenID capability draft
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/1960

### `matrix_context`

Telling the widget who the user is and where it runs (user, device, room, widget id).

#### MSCXXXX: Matrix context action

- **description:** `get_matrix_context` instead of URL template variables
- **state:** missing
- **priority:** medium
- **capabilities:** `widget:…get_matrix_context`
- **implementations:** this repo
- **plan:** continue - needs an MSC
- **link:** docs/parity.md

#### MSC2774: Expose the widget ID to the widget

- **description:** `$matrix_widget_id` URL template variable
- **state:** merged - no spec PR
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - MSC4411 removes URL templates
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2774

#### MSC3662: Allow Widgets to share user mxids to the client

- **description:** Widget tells the client which users it shows
- **state:** draft
- **priority:** low
- **updated:** 2022-01
- **capabilities:** none
- **implementations:** none
- **plan:** undecided
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3662

### `client_context`

Telling the widget about the client: its id, theme and language.

#### MSCXXXX: Client context actions

- **description:** `get_client_context`, `update_theme`, `update_language` actions
- **state:** missing
- **priority:** medium
- **capabilities:** `widget:…get_client_context`, `host:…update_theme`, `host:…update_language`
- **implementations:** this repo
- **plan:** continue - needs an MSC
- **link:** docs/widget-color-scheme.md

#### MSC2873: Identifying clients and user settings in widgets

- **description:** Client id, theme and language as URL variables
- **state:** open
- **priority:** low
- **updated:** 2026-02
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web, matrix-rust-sdk, compat wrapper
- **plan:** replace - MSC4411 removes URL templates; the values move to actions
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2873

### `user_directory_search`

Searching the homeserver's user directory.

#### MSC3973: Search users in the user directory with the Widget API

- **description:** Search the user directory by term
- **state:** legacy - open upstream
- **priority:** low
- **updated:** 2023-03
- **capabilities:** `widget:…search_user_directory`
- **implementations:** matrix-widget-api, Element Web, this repo
- **plan:** continue - action renamed from `user_directory_search`
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3973

## Media and calls

### `media_repository`

Uploading to and downloading from the content repository.

#### MSC4039: Access the Content repository with the Widget API

- **description:** Upload and download files, read the media config
- **state:** legacy - open upstream
- **priority:** low
- **updated:** 2026-10
- **capabilities:** `widget:…get_media_config`, `widget:…upload_file`, `widget:…download_file`
- **implementations:** matrix-widget-api, Element Web, this repo (files as base64)
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4039

### `rtc_transports`

How a call widget finds the media backend of the homeserver.

#### MSC4515: RTC Transports discovery for widgets

- **description:** Ask the client for the homeserver's RTC transports
- **state:** legacy - open upstream
- **priority:** medium
- **updated:** 2026-10
- **capabilities:** `widget:…get_rtc_transports`
- **implementations:** matrix-widget-api, this repo, Element Call (widget)
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4515
- **depends on:** MSC4143

#### MSC3846: Allowing widgets to access TURN servers

- **description:** Stream of TURN server credentials for peer-to-peer calls
- **state:** legacy - open upstream
- **priority:** low
- **updated:** 2022-08
- **capabilities:** `host:…update_turn_servers`
- **implementations:** matrix-widget-api, Element Web, this repo (as `org.matrix.mscXXXX`)
- **plan:** undecided - proposal here: drop `watch` / `unwatch`, keep the subscription capability
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3846

### `rtc_livekit`

Authenticated LiveKit requests the client makes for a call widget.

#### MSC4533: MatrixRTC widget actions for authenticated livekit related endpoints

- **description:** LiveKit token and delegated delayed leave
- **state:** legacy - open upstream
- **priority:** medium
- **updated:** 2026-09
- **capabilities:** `widget:…get_rtc_livekit_token`, `widget:…delegate_rtc_livekit_delayed_leave`
- **implementations:** matrix-widget-api, this repo
- **plan:** continue - actions renamed to start with a verb
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4533
- **depends on:** MSC4143

## Client UI

### `navigation`

Letting the widget open rooms, users or events in the client.

#### MSC2931: Allow widgets to navigate with matrix.to URIs

- **description:** Navigate the client to a matrix.to link
- **state:** legacy - open upstream
- **priority:** low
- **updated:** 2022-05
- **capabilities:** `widget:…navigate`
- **implementations:** matrix-widget-api, Element Web, this repo
- **plan:** undecided - needs evaluation if this really fits the "widget belongs to one room" concept
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2931

### `always_on_screen`

Keeping the widget visible while the user looks at another room.

#### MSCXXXX: Always-on-screen widgets

- **description:** Widget stays on screen (picture in picture)
- **state:** missing - accepted in 2020 as a Google Doc, tracked as issue #3810; no proposal text, no spec PR
- **priority:** medium
- **capabilities:** `widget:…set_always_on_screen`
- **implementations:** matrix-widget-api, Element Web, this repo (as `org.matrix.mscXXXX`)
- **plan:** continue - needs an MSC written on MSC4412
- **link:** https://github.com/matrix-org/matrix-spec-proposals/issues/3810

### `visibility`

Telling the widget whether the user can see it.

#### MSCXXXX: Visibility updates

- **description:** `update_visibility` when the widget is shown or hidden
- **state:** missing
- **priority:** low
- **capabilities:** `host:…update_visibility`
- **implementations:** matrix-widget-api (as `visibility`), Element Web, this repo
- **plan:** continue - needs an MSC
- **link:** docs/parity.md

### `modal_widgets`

A widget opening another widget as a dialog to ask the user for input.

#### MSC2790: Modal widgets (acquiring user input from a widget)

- **description:** Open a dialog widget with client-drawn buttons
- **state:** open
- **priority:** low
- **updated:** 2022-05
- **capabilities:** none
- **implementations:** matrix-widget-api, Element Web
- **plan:** undecided - not built here; can be added later as client callbacks
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2790

### `stickers`

A sticker picker widget that sends stickers through the client.

#### MSC1236: Matrix Widget API v2

- **description:** `m.sticker` action of sticker picker widgets
- **state:** open - tracked as issue #3803, never merged
- **priority:** low
- **updated:** 2026-02
- **capabilities:** `m.sticker`
- **implementations:** matrix-widget-api, Element Web
- **plan:** remove - not supported here
- **link:** https://github.com/matrix-org/matrix-spec-proposals/issues/3803

### `screenshots`

The client asking the widget for a picture of itself.

#### MSC1236: Matrix Widget API v2

- **description:** `screenshot` action, widget returns an image
- **state:** open - tracked as issue #3803, never merged
- **priority:** low
- **updated:** 2026-02
- **capabilities:** `m.capability.screenshot`
- **implementations:** matrix-widget-api
- **plan:** remove - intentionally not supported here
- **link:** https://github.com/matrix-org/matrix-spec-proposals/issues/3803

### `widgets_in_messages`

Widgets shown inside the timeline instead of a room panel.

#### MSCXXXX: Widget deep links

- **description:** Extensible event links to a room widget with context data
- **state:** missing
- **priority:** low
- **capabilities:** none
- **implementations:** none
- **plan:** undecided
- **link:** spec/patch/new/widget-deep-links.md

#### MSC2192: Inline widgets

- **description:** A widget as the content of a message
- **state:** open
- **priority:** low
- **updated:** 2024-10
- **capabilities:** none
- **implementations:** none
- **plan:** undecided
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/2192

#### MSC4214: Embedding Widgets in Messages

- **description:** Widgets embedded in messages, a second approach
- **state:** closed - obsolete
- **priority:** low
- **updated:** 2024-10
- **capabilities:** none
- **implementations:** none
- **plan:** remove
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/4214
