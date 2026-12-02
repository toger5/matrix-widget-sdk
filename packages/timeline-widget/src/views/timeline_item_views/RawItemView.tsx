import type { FC } from "react";

import type { RawItem } from "../../timeline/viewModel";
import { displayName } from "./Avatar";
import { time } from "./format";
import "./RawItemView.css";

/**
 * An event the view model has no kind for: one quiet line (type, sender, time, `+N` when the item
 * holds more events, e.g. the replies of a root that is no message), which opens the events' JSON.
 */
export const RawItemView: FC<{ item: RawItem }> = ({ item }) => {
  const type = item.type || "(no type)";
  const name = item.sender ? displayName(item.sender) : "";
  const extra = item.raw_events.length - 1;
  const json = JSON.stringify(item.raw_events.length === 1 ? item.raw_events[0] : item.raw_events, null, 2);
  const label = [`${type} event`, name && `from ${name}`, `at ${time(item.timestamp)}`, extra > 0 && `and ${extra} related`].filter(Boolean).join(" ");
  return (
    <details className="raw-event">
      <summary aria-label={label}>
        <span className="chevron" aria-hidden="true" />
        <code className="type" title={type}>
          {type}
        </code>
        {name && (
          <>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <span className="sender" title={item.sender}>
              {name}
            </span>
          </>
        )}
        <span className="sep" aria-hidden="true">
          ·
        </span>
        <time className="time" dateTime={new Date(item.timestamp).toISOString()}>
          {time(item.timestamp)}
        </time>
        {extra > 0 && (
          <span className="more" title={`${extra} related events`}>
            +{extra}
          </span>
        )}
      </summary>
      <pre className="json" tabIndex={0} aria-label="Event JSON">
        {json}
      </pre>
    </details>
  );
};
