import { useEffect, useState } from "react";
import { Moon } from "@/features/sky/Moon";
import { shortDuration } from "./describe";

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
 * The bottom of every screen. The moon is Play and Pause, always in the same place; beside
 * it, on the home screen only, are the sleep timer and the drift.
 *
 * @param {object} props
 * @param {boolean} props.playing
 * @param {() => void} props.onTogglePlayback
 * @param {boolean} props.drift
 * @param {number | null} props.sleepEndsAt
 * @param {boolean} props.home whether the home screen is shown
 * @param {(panel: "timer" | "drift") => void} props.onOpen
 */
export function KeyBar({ playing, onTogglePlayback, drift, sleepEndsAt, home, onOpen }) {
  return (
    <nav aria-label="Controls" className="keys">
      <button
        type="button"
        className="key key-timer"
        data-active={sleepEndsAt === null ? undefined : ""}
        inert={!home}
        onClick={() => onOpen("timer")}
      >
        <svg viewBox="0 0 24 22" aria-hidden="true">
          <circle cx="12" cy="11" r="8.6" />
          <path d="M12 6v5l3.4 2.2" />
        </svg>
        <span>
          {sleepEndsAt === null ? "Timer" : <TimeLeft key={sleepEndsAt} endsAt={sleepEndsAt} />}
        </span>
      </button>
      <button
        type="button"
        className="moon-key"
        data-playing={playing ? "" : undefined}
        aria-label={playing ? "Pause" : "Play"}
        onClick={onTogglePlayback}
      >
        <Moon endsAt={playing ? sleepEndsAt : null} />
        <svg viewBox="0 0 92 92" aria-hidden="true">
          <path
            className="moon-play"
            d="M39 32.500c0-1.700 1.900-2.800 3.400-1.900l20.500 13.200c1.400.9 1.400 2.900 0 3.800L42.400 60.800c-1.500.9-3.400-.2-3.400-1.900z"
          />
          <path className="moon-pause" d="M37 32h5.500v28H37zM50 32h5.500v28H50z" />
        </svg>
      </button>
      <button
        type="button"
        className="key key-drift"
        data-active={drift ? "" : undefined}
        inert={!home}
        onClick={() => onOpen("drift")}
      >
        <svg viewBox="0 0 24 22" aria-hidden="true">
          <path
            className="key-wave"
            data-on={drift ? "" : undefined}
            d="M1 11c3.7-7 7.3-7 11 0s7.3 7 11 0"
          />
          <path className="key-flat" data-on={drift ? undefined : ""} d="M1 11h22" />
        </svg>
        <span>{drift ? "Drift on" : "Drift off"}</span>
      </button>
    </nav>
  );
}
