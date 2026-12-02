/** The parts of the widget host's test hook (`window.widgetHost`, packages/widget-host/src/app/testHook.ts) these tests use. */
interface Window {
  widgetHost?: {
    state(): { screen: { kind: string; main?: { widgets: Record<string, { load: { state: string } } | undefined> } } };
    dispatch(intent: { type: string; [field: string]: unknown }): void;
    store(roomId: string): { timeline: { eventId: string; eventType: string }[] } | undefined;
    populate(seed: unknown): Promise<void>;
  };
}
