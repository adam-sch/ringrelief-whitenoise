import { useEffect, useState } from "react";

/** @typedef {"timer" | "drift" | "mixes" | "sounds" | "more"} PanelName */

/** @param {{ children: import("react").ReactNode }} props */
function Icon({ children }) {
  return (
    <svg viewBox="0 0 24 22" aria-hidden="true">
      {children}
    </svg>
  );
}

/**
 * @param {number} minutes
 * @returns {string} e.g. "45m", "1h 30m"
 */
export function shortDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours}h`, (rest > 0 || hours === 0) && `${rest}m`]
    .filter(Boolean)
    .join(" ");
}

/** @param {{ endsAt: number }} props Its own component so only this renders as time passes. */
function TimeLeft({ endsAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
  const left = shortDuration(Math.max(0, Math.ceil((endsAt - now) / 60_000)));
  return (
    <>
      <span className="sr-only">Timer, </span>
      {left}
      <span className="sr-only"> left</span>
    </>
  );
}

/**
 * The keys along the bottom, always in reach. Play is in the middle; the others open a
 * panel, and close it again.
 *
 * @param {object} props
 * @param {boolean} props.playing
 * @param {() => void} props.onTogglePlayback
 * @param {boolean} props.drift
 * @param {number | null} props.sleepEndsAt
 * @param {PanelName | null} props.panel the open one
 * @param {(panel: PanelName) => void} props.onPanel
 */
export function KeyBar({ playing, onTogglePlayback, drift, sleepEndsAt, panel, onPanel }) {
  /** @param {PanelName} name @param {boolean} [active] */
  const key = (name, active = false) => ({
    type: /** @type {const} */ ("button"),
    onClick: () => onPanel(name),
    "aria-expanded": panel === name,
    "data-active": active ? "" : undefined,
  });
  return (
    <nav aria-label="Controls" className="keys">
      <button {...key("timer", sleepEndsAt !== null)}>
        <Icon>
          <circle cx="12" cy="11" r="8.6" />
          <path d="M12 6v5l3.4 2.2" />
        </Icon>
        <span>
          {sleepEndsAt === null ? "Timer" : <TimeLeft key={sleepEndsAt} endsAt={sleepEndsAt} />}
        </span>
      </button>
      <button {...key("drift", drift)}>
        <Icon>
          <path
            className="key-wave"
            data-on={drift ? "" : undefined}
            d="M1 11c3.7-7 7.3-7 11 0s7.3 7 11 0"
          />
          <path className="key-flat" data-on={drift ? undefined : ""} d="M1 11h22" />
        </Icon>
        <span>{drift ? "Drift on" : "Drift off"}</span>
      </button>
      <button
        type="button"
        className="key-play"
        data-playing={playing ? "" : undefined}
        aria-label={playing ? "Pause" : "Play"}
        onClick={onTogglePlayback}
      >
        <svg viewBox="0 0 30 30" aria-hidden="true">
          <path className="key-pause-icon" d="M8.5 6h4v18h-4zM17.5 6h4v18h-4z" />
          <path className="key-play-icon" d="M10 5.5 24 15 10 24.5z" />
        </svg>
      </button>
      <button {...key("mixes")}>
        <Icon>
          <path d="M1 5h22" strokeWidth="5" strokeLinecap="butt" />
          <path d="M1 12.5h22" strokeWidth="3" strokeLinecap="butt" />
          <path d="M1 18.5h22" strokeWidth="1.5" strokeLinecap="butt" />
        </Icon>
        <span>Mixes</span>
      </button>
      <button {...key("sounds")}>
        <Icon>
          <path d="M12 2.5v17M3.5 11h17" />
        </Icon>
        <span>Sounds</span>
      </button>
    </nav>
  );
}
