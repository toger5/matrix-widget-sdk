/** Opens this widget in the widget host's DevBackend (widget host README, "URL parameters") and talks to the host's test hook. */
import type { FrameLocator, Page } from "@playwright/test";

export const HOST = "http://localhost:5173/";
export const WIDGET_URL = "http://localhost:5176/";
export const ROOM = "!room:example.org";
export const EVENT = { type: "m.widget", state_key: "timeline", content: { name: "Timeline widget", url: WIDGET_URL, uses_widget_api: true } };
export const WIDGET_ID = `${ROOM}|${EVENT.type}/${EVENT.state_key}`;

export async function openWidget(page: Page): Promise<FrameLocator> {
  await page.goto(`${HOST}?${new URLSearchParams({ room: ROOM, event: JSON.stringify(EVENT), autoload: "1", autoApprove: "1" })}`);
  return page.frameLocator(`iframe[src^="${WIDGET_URL}"]`);
}

/** The host's load state of the widget (`ready` after `notify_ready`). */
export const loadState = (page: Page) =>
  page.evaluate((id) => {
    const screen = window.widgetHost?.state().screen;
    return screen?.kind === "main" ? screen.main?.widgets[id]?.load.state : undefined;
  }, WIDGET_ID);

/** Sends an event into the room through the host's DevBackend; resolves with its event id. */
export async function send(page: Page, event: { type: string; sender?: string; content: Record<string, unknown> }): Promise<string> {
  return page.evaluate(
    ({ room, event }) => {
      window.widgetHost!.dispatch({ type: "roomTools/sendEvent", roomId: room, event: { sender: "@alice:example.org", ...event } });
      return window.widgetHost!.store(room)!.timeline.at(-1)!.eventId;
    },
    { room: ROOM, event },
  );
}

/** Resets the host to a room with this widget open and `messages` text messages in its timeline cache (`window.widgetHost.populate`). */
export async function openWithHistory(page: Page, messages: number): Promise<FrameLocator> {
  const widget = await openWidget(page);
  // the start from the URL parameters has to be over, or it replaces the seed
  await widget.locator("#status", { hasText: "ready" }).waitFor();
  const timeline = Array.from({ length: messages }, (_, i) => ({ type: "m.room.message", content: { msgtype: "m.text", body: `message ${i + 1}` } }));
  await page.evaluate(
    (seed) => window.widgetHost!.populate(seed),
    {
      userId: "@alice:example.org",
      rooms: [{ id: ROOM, name: "History", widgets: [EVENT], timeline }],
      behavior: { autoApproveCapabilities: true },
      open: [{ room: ROOM, widgets: [`${EVENT.type}/${EVENT.state_key}`] }],
      sidePanel: null,
    },
  );
  return widget;
}

/** Sets a state event of the room through the host's DevBackend, as its user (`@alice:example.org`). */
export async function sendState(page: Page, event: { type: string; stateKey: string; content: Record<string, unknown> }): Promise<void> {
  await page.evaluate(({ room, event }) => window.widgetHost!.dispatch({ type: "roomTools/sendState", roomId: room, event }), { room: ROOM, event });
}
