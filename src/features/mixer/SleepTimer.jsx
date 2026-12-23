import { useEffect, useState } from "react";

/** Sleep timer lengths offered, in minutes. */
export const SLEEP_TIMER_MINUTES = [15, 30, 60, 90];

/**
 * @param {number} ms
 * @returns {string} e.g. "1:05:09", "4:07"
 */
export function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

/**
 * Stops playback after a while, fading out over the last minute.
 *
 * @param {object} props
 * @param {number | null} props.endsAt Date.now() timestamp, or null when off
 * @param {(minutes: number) => void} props.onStart
 * @param {() => void} props.onCancel
 */
export function SleepTimer({ endsAt, onStart, onCancel }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm">Sleep timer</legend>
      {endsAt === null ? (
        <div className="flex flex-wrap gap-2">
          {SLEEP_TIMER_MINUTES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => onStart(minutes)}
              aria-label={`Stop after ${minutes} minutes`}
              className="min-h-11 rounded-full border px-4 text-sm"
            >
              {minutes} min
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <Countdown endsAt={endsAt} />
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-md border px-3 text-sm"
          >
            Cancel timer
          </button>
        </div>
      )}
    </fieldset>
  );
}

/**
 * Its own component so only the countdown re-renders every second, not the mixer.
 *
 * @param {{ endsAt: number }} props
 */
function Countdown({ endsAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return (
    <p role="timer" aria-live="off" className="tabular-nums">
      Stops in {formatRemaining(endsAt - now)}
    </p>
  );
}
