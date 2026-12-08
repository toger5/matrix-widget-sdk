> **Draft in matrix-widget-sdk.** Status: draft. Implemented here: not yet.
> Related patches: none. Remove this block when opening the MSC.

# MSCXXXX: Widget timeline deep links

A widget is a room app that renders room data, and lets the user interact with it, in a custom
way. Widgets live next to the timeline, and there have been many requests to bring them into the
timeline as well:
[MSC2192](https://github.com/matrix-org/matrix-spec-proposals/pull/2192) (Inline widgets) and
[MSC4214](https://github.com/matrix-org/matrix-spec-proposals/pull/4214) (Embedding Widgets in
Messages). Both put the widget itself, its URL and metadata, into a timeline event.

This MSC solves the same problem with a different approach that adds less complexity to the
spec. Its main motivation is that executing arbitrary web apps while the user scrolls through a
timeline is a dangerous pattern. Making it safe needs so many prompts and approvals that the
intended experience, scrolling through the timeline and seeing tiles rendered as iframes, is lost.

Instead of putting widget metadata into a timeline message, this MSC introduces deep links: a
timeline event links to a widget that already exists in the room and says in which state or view
it should open. Clients can build the same user experience as with the inline widgets proposed
before, but with the trust and capability model that room widgets already have.

The big advantage: once a user has approved (and the client has stored) the capabilities of a room
widget, every deep link in the timeline can open that known widget without asking again.

## Proposal

An extensible event content block, `m.widget`, is added. It can be part of any timeline event. If
the client supports widgets and the linked widget exists in the room, it shows a button that opens
the widget, or renders the widget's iframe inside the message.

### The content block `m.widget`

```json5
"m.widget": {
  "widget_state_key": string,
  "context_data": {
    "arbitrary_data": "the widget can request",
  },
  "allow_inline": boolean,
}
```

 * `widget_state_key`: the ID of the widget this event links to, which is the state key of its
   `m.widget` state event
   ([MSC4411](https://github.com/matrix-org/matrix-spec-proposals/pull/4411)).
 * `context_data`: data the widget can acquire on startup. This allows custom behaviour. Examples:
   * A PDF viewer gets an `mxc://` URI and knows which document to show.
   * A PDF signing tool additionally gets a sign flag with coordinates, so that it shows the
     recipients where to sign.
   * A whiteboard gets a position on the board, a shared document a comment to scroll to.
 * `allow_inline`: a link can be rendered as a button or as an iframe inlined in the timeline. The
   sender sets this flag to `false` if the widget should never be rendered inline (a PDF signing
   tool might always want to be shown in a dedicated room widget window). Clients have the last
   say: some clients always open widgets in a separate window because of constraints of their UI
   toolkit or platform.

### The action `m.get_deep_link_context` (widget -> host)

A new action is introduced:

| | |
|---|---|
| **action** | `m.get_deep_link_context` |
| **capability** | `widget:m.get_deep_link_context` |
| **request** | `{}` |
| **response** | `{"message_event_id": string, "context_data": {...}}` |

With this action the widget reads the information of the deep link it was opened from. It can do
so before it sends `m.notify_ready`
([MSC4412](https://github.com/matrix-org/matrix-spec-proposals/pull/4412)), so it is shown in the
correct state from the start.

The action can be combined with any other action of the widget API:

 * The `context_data` can contain other event IDs, so that the widget can use the data of other
   Matrix events for what it shows.
 * The `context_data` can contain a prefilled form, so that the user only has to fill in the
   fields that are left.
 * The widget can combine the `context_data` with the result of any other action it holds the
   capability for, such as `m.send_event` or `m.get_matrix_context`. For example, two users can
   get a different prefill from the same `m.widget` timeline event.

Because it builds on the existing capability system of the widget API, this one action covers a
wide variety of use cases.

## Potential issues

 * **The name `m.widget` is taken twice.** It is the type of the widget state event (MSC4411), and
   MSC2192 and MSC4214 each define an `m.widget` content block with different properties. A client
   that implements one of those would misread this block. A name of its own, such as
   `m.widget_link`, avoids this.
 * **Dangling links.** The link names a state key. If the widget is removed, the link opens
   nothing; if its `url` is changed, the link opens another app than the sender meant, with
   `context_data` that was written for the old one. Clients should render a link to a widget that
   does not exist as its fallback, and widgets have to ignore `context_data` they do not
   understand.
 * **The widget is already open.** `m.get_deep_link_context` is a request of the widget, which it
   sends on startup. When the user activates a link while the widget is running, the widget does
   not know that there is new context. This MSC does not yet say whether the host reloads the
   widget (which ends a running call or loses unsaved input) or tells it in another way.
 * **The widget was not opened from a link.** The response of `m.get_deep_link_context` is not yet
   defined for this case.
 * **Several instances of one widget.** MSC4411 and MSC4412 describe one instance per widget.
   Inline rendering creates one instance per visible message, in addition to the one that may be
   open next to the timeline. Each of them performs its own handshake; whether they share stored
   capability approvals, and how actions such as `m.set_always_on_screen` behave for an inline
   instance, is not yet defined.
 * **`allow_inline` is set per message, not per widget.** The sender of the event decides it,
   which is only the widget when the widget sent the event itself. Another sender can set it to
   `true` for a widget that cannot be rendered inline.
 * **Fallback.** Clients that do not support this MSC, and all clients when the widget is missing,
   only show the other content blocks of the event. Senders have to include a meaningful `m.text`.
 * **Widgets without the widget API.** A widget without `uses_widget_api` (MSC4412) and legacy
   widgets can be opened from a link, but can never read the `context_data`.
 * **Edits.** It is not yet defined whether the link of the latest edit or of the original event
   applies, and what an inline instance does when its event is edited.
 * **Performance.** A timeline with many links to inline widgets loads many web apps. Clients
   should limit the number of inline instances and unload those that are scrolled out of view.

## Alternatives

 * **Dedicated timeline widgets** (MSC2192, MSC4214): the event carries the widget's `url`. Every
   message can bring a new web app from a new origin, sent by anyone who can send messages. The
   client has to ask for consent per message (or per origin) before loading, and again for
   capabilities, or it executes unknown apps while the user scrolls. With deep links only widgets
   that a user with the power level for `m.widget` state events added to the room can be opened,
   and they are approved once.
 * **Putting the context into the widget URL** (a query or fragment appended to the `url` of the
   state event): MSC4411 removes URL templates on purpose. A query is sent to the widget's server,
   which leaks data of a possibly encrypted room, and a URL cannot be read again when a running
   widget gets a new link.
 * **A URI instead of a content block** (a `matrix:` URI or `matrix.to` link with a widget and its
   data as parameters): it works in any text, but the data has to be URL-encoded, there is no
   place for a fallback or for `allow_inline`, and clients cannot tell which messages to render
   as a widget without parsing every link.
 * **Only passing the event ID**, the widget reads the event itself with an action for reading the
   timeline: the widget needs the capability to read every event type a link can be attached to,
   which usually includes `m.room.message`. That is far more than the one event it was opened from.
 * **A host action that pushes the context** instead of a request of the widget: before
   `m.notify_ready` the widget cannot know whether to wait for it. It is however a fit for links
   that are activated while the widget is running (see "Potential issues").
 * **Linking to the widget `url`** instead of the state key: the link survives when the widget is
   removed and added again, but it is ambiguous when a room has the same app twice, and it puts a
   URL of the sender's choice back into the timeline.

## Security considerations

 * **No new code is executed.** A link can only open a widget that is in the room state of the
   room the event was sent to. Clients MUST ignore the block when no valid `m.widget` state event
   with that state key exists, and MUST NOT take a URL from the timeline event.
 * **`context_data` is untrusted input.** Everyone who can send events to the room can write it,
   for a widget that holds capabilities the user approved for other reasons (a confused deputy).
   Widgets MUST validate it and MUST NOT perform an action with consequences (sending an event,
   signing, deleting) because of `context_data` alone, without the user confirming it in the
   widget. The response contains the event ID, but not the sender: a widget that needs to know who
   wrote the link has to read the event.
 * **Loading a widget inline tells its server that the user saw the message**, together with the
   user's IP address, and it does so without a click. Clients SHOULD only load a widget inline
   when the user has opened and approved that widget before, and show the button otherwise.
   Clients SHOULD offer a setting to never load widgets inline.
 * **An inline widget looks like content of the message.** Its content is chosen by the widget
   and, through `context_data`, by the sender. Clients SHOULD show the name of the widget with the
   inline frame and limit its size, so that it cannot pass for other parts of the client's UI or
   for other messages.
 * **A changed widget.** When the `url` of a widget changes, its approvals are not inherited
   (MSC4411), so a link never gives a replaced widget capabilities the user did not approve for
   it. The replaced widget does receive `context_data` written for the old one.
 * **Encryption.** In an encrypted room the block is part of the encrypted event content, so the
   `context_data` is not visible to the homeserver, unlike the widget state event. Granting
   `widget:m.get_deep_link_context` discloses the `context_data` of the links the user opens to
   the widget, and nothing else of the event.

## Unstable prefix

While this MSC is not part of the spec, implementations use `org.matrix.mscXXXX` instead of `m`:

| Stable                           | Unstable                                          |
|----------------------------------|---------------------------------------------------|
| `m.widget` (content block)       | `org.matrix.mscXXXX.widget`                       |
| `m.get_deep_link_context`        | `org.matrix.mscXXXX.get_deep_link_context`        |
| `widget:m.get_deep_link_context` | `widget:org.matrix.mscXXXX.get_deep_link_context` |

## Dependencies

[MSC4411](https://github.com/matrix-org/matrix-spec-proposals/pull/4411) (the `m.widget` state
event and its state key as the widget ID) and
[MSC4412](https://github.com/matrix-org/matrix-spec-proposals/pull/4412) (envelope, capability
format, `m.notify_ready`). The content block follows extensible events
([MSC1767](https://github.com/matrix-org/matrix-spec-proposals/pull/1767)).
