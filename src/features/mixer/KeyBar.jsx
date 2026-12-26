import { useEffect, useState } from "react";
import { shortDuration } from "./describe";
import { timeLeft } from "./sleep-timer";

/**
 * Its own component so only this renders as time passes.
 *
 * @param {{ sleepTimer: import("./sleep-timer").SleepTimer }} props
 */
function TimeLeft({ sleepTimer }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
  const left = shortDuration(Math.ceil(timeLeft(sleepTimer, now) / 60_000));
  return (
    <>
      <span className="sr-only">Timer, </span>
      {left}
      <span className="sr-only"> left</span>
    </>
  );
}

/**
 * The bottom of the screen, always in use: Play in the middle, and beside it what opens a
 * sheet. Each of those says how things are: the time left, whether the mix drifts, which
 * mix is loaded. A second touch closes its sheet again.
 *
 * @param {object} props
 * @param {boolean} props.playing
 * @param {() => void} props.onTogglePlayback
 * @param {boolean} props.drift
 * @param {import("./sleep-timer").SleepTimer | null} props.sleepTimer
 * @param {string | null} props.mixName of the saved mix that is loaded
 * @param {string | null} props.open the sheet that is open
 * @param {(sheet: "timer" | "drift" | "mixes" | "sounds") => void} props.onOpen opens it, or
 *   closes it if it is open
 */
export function KeyBar({ playing, onTogglePlayback, drift, sleepTimer, mixName, open, onOpen }) {
  /** @param {"timer" | "drift" | "mixes" | "sounds"} sheet */
  const opens = (sheet) => ({
    type: /** @type {const} */ ("button"),
    className: "key",
    "aria-haspopup": /** @type {const} */ ("dialog"),
    "aria-expanded": open === sheet,
    onClick: () => onOpen(sheet),
  });
  return (
    <nav aria-label="Controls" className="keys">
      <button {...opens("timer")} data-active={sleepTimer === null ? undefined : ""}>
        <svg viewBox="0 0 28 22" aria-hidden="true">
          <circle cx="14" cy="11" r="9" />
          <path d="M14 5.500V11l3.600 2.400" />
        </svg>
        <span>
          {sleepTimer === null ? (
            "Timer"
          ) : (
            <TimeLeft key={JSON.stringify(sleepTimer)} sleepTimer={sleepTimer} />
          )}
        </span>
      </button>
      <button {...opens("drift")} data-active={drift ? "" : undefined}>
        <svg viewBox="0 0 28 22" aria-hidden="true">
          <path
            className="key-wave"
            data-on={drift ? "" : undefined}
            d="M2 11c4-7.500 8-7.500 12 0s8 7.500 12 0"
          />
          <path className="key-flat" data-on={drift ? undefined : ""} d="M2 11h24" />
        </svg>
        <span>{drift ? "Drift on" : "Drift off"}</span>
      </button>
      <button
        type="button"
        className="play"
        data-place="play"
        data-playing={playing ? "" : undefined}
        aria-label={playing ? "Pause" : "Play"}
        onClick={onTogglePlayback}
      >
        <svg viewBox="0 0 30 30" aria-hidden="true">
          <path className="play-pause" d="M9 7h3.600v16H9zM17.400 7H21v16h-3.600z" />
          <path className="play-play" d="M10.500 6.500 23 15l-12.500 8.500z" />
        </svg>
      </button>
      <button
        {...opens("mixes")}
        data-active={mixName ? "" : undefined}
        aria-label={mixName ? `Mixes, ${mixName} is loaded` : "Mixes"}
      >
        <svg viewBox="0 0 28 22" aria-hidden="true">
          <path d="M3 4h22M3 11h13M3 18h18" />
        </svg>
        <span>{mixName ?? "Mixes"}</span>
      </button>
      <button {...opens("sounds")}>
        <svg viewBox="0 0 28 22" aria-hidden="true">
          <path d="M14 2.500v17M5.500 11h17" />
        </svg>
        <span>Add</span>
      </button>
    </nav>
  );
}
