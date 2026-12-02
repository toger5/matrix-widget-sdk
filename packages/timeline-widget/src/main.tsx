/**
 * Timeline widget on matrix-widget-sdk (wasm): connects to the host, requests the capabilities to
 * read the timeline, and renders it. `#status` shows how far it got (`loading`, `connected`,
 * `ready`, or `error: …`).
 */
import init, { WidgetApi, initLogging } from "@matrix-widget-sdk/widget";
import { createRoot } from "react-dom/client";

import "./styles.css";

import { App } from "./App";
import { CAPABILITIES } from "./capabilities";
import { MediaDownloads } from "./timeline/mediaDownloads";
import { TimelineSource } from "./timeline/source";

const status = document.querySelector<HTMLOutputElement>("#status")!;
const setStatus = (text: string) => (status.textContent = text);

/**
 * Resolves when the host answered the capability request (`update_capabilities`), whatever it
 * granted: a read without the capability fails and shows up in `#status`.
 */
const answered = (api: WidgetApi) => new Promise<void>((resolve) => api.onCapabilitiesChanged(() => resolve()));

try {
  await init();
  // `?log=<level>&logFilter=<RUST_LOG spec>`: what the SDK writes to the console (default: warn).
  const params = new URLSearchParams(location.search);
  if (params.get("log")) initLogging(params.get("log")!, params.get("logFilter"));

  const api = WidgetApi.connectToParent();
  setStatus("connected");
  const granted = answered(api);
  await api.requestCapabilities(CAPABILITIES);
  await api.notifyReady();
  await granted;

  const source = new TimelineSource(api);
  createRoot(document.querySelector("#root")!).render(<App source={source} media={new MediaDownloads(api)} />);
  await source.start();
  setStatus("ready");
} catch (e) {
  setStatus(`error: ${e instanceof Error ? e.message : String(e)}`);
  throw e;
}
