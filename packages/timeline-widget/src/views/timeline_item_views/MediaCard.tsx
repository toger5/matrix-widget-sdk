import "./MediaCard.css";

import { type FC, useEffect, useId, useRef, useState } from "react";

import type { MediaFields } from "../../timeline/viewModel";
import { bytes, duration } from "./format";
import { MediaIcon } from "./MediaIcons";
import { FileName, MediaSummary, mediaTitle } from "./MediaSummary";
import { NOT_LOADABLE, useMediaUrl } from "./MediaUrlContext";

/**
 * Audio or a file as a one-line card, by `media.mediatype` (`m.audio`: audio; anything else: file).
 *
 * - Audio: a round play button, the name, and `🔒 0:04 · 50.8 KB` below it. With a URL
 *   (`MediaUrlContext`) the button plays a hidden `<audio>` and the line shows `0:01 / 0:04`;
 *   without one it is unavailable (see below).
 * - File: a type tile, the name (middle ellipsis), `🔒 2.0 MB · PDF` (the format, see `fileFormat`), and a download
 *   link; without a URL an unavailable button in its place.
 *
 * An unavailable control is `aria-disabled` (not `disabled`): it stays focusable and does nothing,
 * and says why (`NOT_LOADABLE`) in its title and its accessible description.
 *
 * The root is `.media-card` with `data-mediatype`, `data-mxc` and every detail in its title. At most
 * 360 px wide, never wider than its column.
 */
export const MediaCard: FC<{ media: MediaFields }> = ({ media }) => (media.mediatype === "m.audio" ? <AudioCard media={media} /> : <FileCard media={media} />);

const AudioCard: FC<{ media: MediaFields }> = ({ media }) => {
  const url = useMediaUrl(media);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState<number | undefined>(undefined);
  useEffect(() => {
    setPlaying(false);
    setElapsed(undefined);
  }, [url]);
  const toggle = () => {
    const element = audio.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setPlaying(false));
    else element.pause();
  };
  const total = media.duration_ms;
  const reason = useId();
  const unavailable = url === undefined;
  return (
    <div className="media-card" data-mediatype={media.mediatype} data-mxc={media.url} data-playing={playing || undefined} title={mediaTitle(media)}>
      <button
        type="button"
        className="media-button"
        data-action="play"
        aria-disabled={unavailable || undefined}
        aria-describedby={unavailable ? reason : undefined}
        title={unavailable ? NOT_LOADABLE : undefined}
        aria-label={`${playing ? "Pause" : "Play"} ${media.filename}`}
        onClick={unavailable ? undefined : toggle}
      >
        <MediaIcon name={playing ? "pause" : "play"} size={16} />
      </button>
      {unavailable && <Unavailable id={reason} />}
      <div className="text">
        <FileName name={media.filename} className="name" />
        {elapsed === undefined ? (
          <MediaSummary media={media} />
        ) : (
          <span className="media-summary progress">
            <span className="parts">
              {duration(elapsed)}
              {total !== undefined && ` / ${duration(total)}`}
              {media.size !== undefined && ` · ${bytes(media.size)}`}
            </span>
          </span>
        )}
      </div>
      {url !== undefined && (
        <audio
          ref={audio}
          src={url}
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setElapsed(undefined);
          }}
          onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime * 1000)}
        />
      )}
    </div>
  );
};

const FileCard: FC<{ media: MediaFields }> = ({ media }) => {
  const url = useMediaUrl(media);
  const reason = useId();
  return (
    <div className="media-card" data-mediatype={media.mediatype} data-mxc={media.url} title={mediaTitle(media)}>
      <span className="tile">
        <MediaIcon name="file" size={20} />
      </span>
      <div className="text">
        <FileName name={media.filename} className="name" />
        <MediaSummary media={media} fields={["lock", "size", "format"]} />
      </div>
      {url !== undefined ? (
        <a className="media-button" data-action="download" href={url} download={media.filename} aria-label={`Download ${media.filename}`}>
          <MediaIcon name="download" size={16} />
        </a>
      ) : (
        <>
          <button type="button" className="media-button" data-action="download" aria-disabled="true" aria-describedby={reason} title={NOT_LOADABLE} aria-label={`Download ${media.filename}`}>
            <MediaIcon name="download" size={16} />
          </button>
          <Unavailable id={reason} />
        </>
      )}
    </div>
  );
};

/** Why a control is unavailable: hidden, only its `aria-describedby` reads it (not read again in the flow). */
const Unavailable: FC<{ id: string }> = ({ id }) => (
  <span id={id} hidden>
    {NOT_LOADABLE}
  </span>
);
