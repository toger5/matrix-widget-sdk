/**
 * Widget state events of the repository's test widgets (`packages/test-widgets`, port 5175 of
 * `npm run dev`). Plain data: the rooms the URL parameters describe, the "Test widget" forms
 * (Send state of the Dev tools, Add widget) and the tests use them.
 */
import type { StateEvent } from "./widgetStateEvent";

/**
 * Where the test widgets are served, with a trailing slash: `VITE_TEST_WIDGETS_URL` at build time
 * (the dev site sets it, see `scripts/build-dev-site.mjs`), else the dev server of `npm run dev`.
 * A path is resolved against this app's base URL, so `../widgets/` names a sibling of the app.
 */
export const TEST_WIDGETS_URL = new URL(
  import.meta.env.VITE_TEST_WIDGETS_URL || "http://localhost:5175/",
  new URL(import.meta.env.BASE_URL, globalThis.location?.origin ?? "http://localhost"),
).href;

export const EXAMPLE_NEW: StateEvent = {
  type: "m.widget",
  state_key: "widget-1",
  content: { name: "New test widget", url: `${TEST_WIDGETS_URL}new/`, uses_widget_api: true },
};

/** The new test widget under the unstable event type of MSC4411. */
const EXAMPLE_MSC4411: StateEvent = {
  type: "org.matrix.msc4411.widget",
  state_key: "widget-1",
  content: { name: "MSC4411 test widget", url: `${TEST_WIDGETS_URL}new/`, uses_widget_api: true },
};

export const EXAMPLE_LEGACY: StateEvent = {
  type: "im.vector.modular.widgets",
  state_key: "widget-1",
  content: {
    type: "m.custom",
    name: "Legacy test widget",
    // Template variables are resolved by the compat wrapper, not by this host. The base url
    // variable produces a nested `https://` inside the already nested legacy url.
    url: `${TEST_WIDGETS_URL}legacy/?title=$title&widgetId=$matrix_widget_id&userId=$matrix_user_id&baseUrl=$org.matrix.msc4039.matrix_base_url&theme=$org.matrix.msc2873.client_theme`,
    waitForIframeLoad: true,
    creatorUserId: "@alice:example.org",
    data: { title: "Notes & more" },
  },
};

/**
 * Where the timeline widget (`packages/timeline-widget`) is served, with a trailing slash:
 * `VITE_TIMELINE_WIDGET_URL` at build time (resolved like `VITE_TEST_WIDGETS_URL`; the dev site
 * serves it below the test widgets), else its dev server (`npm run dev -w @matrix-widget-tools/timeline-widget`).
 */
export const TIMELINE_WIDGET_URL = new URL(
  import.meta.env.VITE_TIMELINE_WIDGET_URL || "http://localhost:5176/",
  new URL(import.meta.env.BASE_URL, globalThis.location?.origin ?? "http://localhost"),
).href;

/** The timeline widget: an example of a real widget on matrix-widget-sdk. Not part of `npm run dev`. */
export const EXAMPLE_TIMELINE: StateEvent = {
  type: "m.widget",
  state_key: "timeline",
  content: { name: "Timeline widget", url: TIMELINE_WIDGET_URL, uses_widget_api: true },
};

/** A widget of the "Test widget" form: `id` is what the form's draft names it by, `label` what the form adds to the event type. */
export interface TestWidget {
  id: string;
  label: string;
  event: StateEvent;
}

/** The widgets of the "Test widget" form: the test widget of every widget event type (in the order of `WIDGET_EVENT_TYPES`), then the example widgets. */
export const TEST_WIDGETS: TestWidget[] = [
  { id: "new", label: "new test widget", event: EXAMPLE_NEW },
  { id: "msc4411", label: "new test widget", event: EXAMPLE_MSC4411 },
  { id: "legacy", label: "legacy test widget", event: EXAMPLE_LEGACY },
  { id: "timeline", label: "timeline widget (port 5176)", event: EXAMPLE_TIMELINE },
];
