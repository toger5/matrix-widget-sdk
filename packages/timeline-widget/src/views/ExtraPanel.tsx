/**
 * The extra panel: a second view next to the timeline that an item view can ask for (a thread's
 * replies; later a call's details), through `useExtraPanel()`.
 *
 * `ExtraPanelLayout` wraps the timeline's scroller and decides by its own width (not the window's:
 * the widget runs in an iframe of any size) how the panel is shown:
 * - narrower than `SPLIT_MIN_WIDTH`: a bottom drawer over the timeline, with a scrim; modal
 *   (`role="dialog"`, the timeline is `inert`), closed by its close button, the scrim or Esc.
 * - wider: a split, the panel as a column right of the timeline (`role="complementary"`).
 *
 * The panel shows `render(item)` of the item it was opened for, re-read by `itemKey` on every
 * change of the view model, so it follows live updates; it closes when the item is gone. Focus
 * moves into the panel when it opens and back to `origin` when it closes.
 *
 * Motion (View Transitions API, skipped under reduced motion or without the API): the panel slides
 * in, and the `[data-morph]` elements inside `morph` (the opening item's cards) fly to the panel's
 * `[data-morph]` elements, paired from the end (the newest with the newest). The names exist only
 * during a transition, so several items can carry `data-morph` without colliding.
 */
import "./ExtraPanel.css";

import { createContext, type FC, type KeyboardEvent, type ReactNode, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { TimelineItem } from "../timeline/viewModel";

/** Below this width (px) of the layout, the panel is a bottom drawer; from it on, a split. */
export const SPLIT_MIN_WIDTH = 640;

export interface ExtraPanelRequest {
  /** The item the panel is about; the panel closes when the view model no longer has it. */
  itemKey: string;
  /** The panel's heading. */
  title: string;
  /** The panel's content for the current state of the item. */
  render: (item: TimelineItem) => ReactNode;
  /** Gets the focus back when the panel closes (the button that opened it). */
  origin?: HTMLElement;
  /** Holds the `[data-morph]` elements that fly into the panel's `[data-morph]` elements. */
  morph?: HTMLElement;
}

export interface ExtraPanelApi {
  open(request: ExtraPanelRequest): void;
  close(): void;
  /** The `itemKey` of the open panel. */
  openKey: string | undefined;
  mode: "drawer" | "split";
}

const ExtraPanelContext = createContext<ExtraPanelApi>({ open: () => {}, close: () => {}, openKey: undefined, mode: "drawer" });

/** The extra panel of the surrounding `ExtraPanelLayout`; without one, open and close do nothing. */
export const useExtraPanel = () => useContext(ExtraPanelContext);

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Gives `view-transition-name`s `xp-morph-0…` to the last of `elements` (0 = the last one); returns the count named. */
function nameMorphs(elements: HTMLElement[], count = elements.length): number {
  const named = elements.slice(Math.max(0, elements.length - count)).reverse();
  named.forEach((el, i) => {
    el.style.viewTransitionName = `xp-morph-${i}`;
    el.style.setProperty("view-transition-class", "xp-morph");
  });
  return named.length;
}
const morphsIn = (root: Element | null | undefined) => (root ? [...root.querySelectorAll<HTMLElement>("[data-morph]")] : []);
const clearMorphs = (elements: HTMLElement[]) =>
  elements.forEach((el) => {
    el.style.viewTransitionName = "";
    el.style.removeProperty("view-transition-class");
  });

export const ExtraPanelLayout: FC<{ items: TimelineItem[]; children: ReactNode }> = ({ items, children }) => {
  const layout = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [request, setRequest] = useState<ExtraPanelRequest>();
  const [mode, setMode] = useState<"drawer" | "split">("drawer");
  const titleId = useId();
  /** Where the focus goes after the panel closed. */
  const restoreFocus = useRef<HTMLElement>(undefined);
  const requestRef = useRef(request);
  requestRef.current = request;

  useLayoutEffect(() => {
    const el = layout.current!;
    const measure = () => setMode(el.clientWidth < SPLIT_MIN_WIDTH ? "drawer" : "split");
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /** Applies a state change, animated by a view transition when the browser can and the reader wants motion. */
  const transition = useCallback((next: ExtraPanelRequest | undefined) => {
    const current = requestRef.current;
    const startViewTransition = document.startViewTransition?.bind(document);
    // switching between two items, or no motion: no transition
    if (!startViewTransition || reducedMotion() || (current && next)) {
      setRequest(next);
      return;
    }
    const el = layout.current!;
    const opening = next !== undefined;
    const originMorphs = morphsIn((opening ? next : current)?.morph);
    let panelMorphs: HTMLElement[] = [];
    el.dataset.vt = opening ? "open" : "close";
    let named = opening ? nameMorphs(originMorphs) : 0;
    if (!opening) {
      panelMorphs = morphsIn(panel.current);
      named = nameMorphs(panelMorphs, Math.min(panelMorphs.length, originMorphs.length));
    }
    const vt = startViewTransition(() => {
      flushSync(() => setRequest(next));
      if (opening) {
        clearMorphs(originMorphs);
        panelMorphs = morphsIn(panel.current);
        nameMorphs(panelMorphs, Math.min(panelMorphs.length, named));
      } else {
        clearMorphs(panelMorphs);
        nameMorphs(originMorphs, named);
      }
    });
    // skipped (another transition, a hidden page): the state change still happens, nothing to report
    vt.ready.catch(() => {});
    vt.finished.finally(() => {
      delete el.dataset.vt;
      clearMorphs(originMorphs);
      clearMorphs(panelMorphs);
    });
  }, []);

  const open = useCallback(
    (next: ExtraPanelRequest) => {
      restoreFocus.current = next.origin;
      transition(next);
    },
    [transition],
  );
  const close = useCallback(() => {
    if (requestRef.current) transition(undefined);
  }, [transition]);

  const item = request && items.find((i) => i.key === request.itemKey);
  // the item is gone (the timeline was reset): close
  useEffect(() => {
    if (request && !item) setRequest(undefined);
  }, [request, item]);

  // focus: into the panel when it opens (or shows another item), back to where it was opened from when it closes
  const openKey = item ? request!.itemKey : undefined;
  useLayoutEffect(() => {
    if (openKey) panel.current?.focus({ preventScroll: true });
    else if (restoreFocus.current?.isConnected) {
      restoreFocus.current.focus({ preventScroll: true });
      restoreFocus.current = undefined;
    }
  }, [openKey]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };

  const api = useMemo<ExtraPanelApi>(() => ({ open, close, openKey, mode }), [open, close, openKey, mode]);
  const drawer = mode === "drawer";

  return (
    <ExtraPanelContext.Provider value={api}>
      <div className="timeline-layout" ref={layout} data-mode={mode} data-open={openKey ? "" : undefined}>
        <div className="timeline-main" inert={drawer && openKey !== undefined}>
          {children}
        </div>
        {item && drawer && <div className="extra-panel-scrim" aria-hidden="true" onClick={close} />}
        {item && (
          <section
            className="extra-panel"
            ref={panel}
            role={drawer ? "dialog" : "complementary"}
            aria-modal={drawer || undefined}
            aria-labelledby={titleId}
            tabIndex={-1}
            onKeyDown={onKeyDown}
          >
            {drawer && <span className="extra-panel-handle" aria-hidden="true" />}
            <header className="extra-panel-header">
              <h2 className="extra-panel-title" id={titleId}>
                {request!.title}
              </h2>
              <button type="button" className="extra-panel-close" aria-label={`Close ${request!.title.toLowerCase()}`} onClick={close}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                </svg>
              </button>
            </header>
            <div className="extra-panel-body">{request!.render(item)}</div>
          </section>
        )}
      </div>
    </ExtraPanelContext.Provider>
  );
};
