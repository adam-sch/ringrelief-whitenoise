import { useEffect, useState } from "react";

/** The moon starts to set this long before the sleep timer ends. */
const SETTING_MS = 60 * 60_000;

/** Often enough that each step is too small to see; the steps are eased as well. */
const STEP_MS = 30_000;

/**
 * @param {number | null} endsAt when the sleep timer ends (a Date.now() timestamp)
 * @param {number} now
 * @returns {number} how far the moon has set, from 0 (up) to 1 (the timer has ended)
 */
export function moonSet(endsAt, now) {
  if (endsAt === null) return 0;
  return Math.min(1, Math.max(0, 1 - (endsAt - now) / SETTING_MS));
}

/**
 * The moon in the header. It rocks a little, slowly, and over the last hour of the sleep
 * timer it sinks and turns from amber to ember: a clock that needs no reading. Setting or
 * cancelling a timer moves it there gently (the transitions in sky.css).
 *
 * @param {{ endsAt: number | null }} props
 */
export function Moon({ endsAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const update = () => setNow(Date.now());
    const first = setTimeout(update); // the time from the last timer is old
    const steps = setInterval(update, STEP_MS);
    return () => {
      clearTimeout(first);
      clearInterval(steps);
    };
  }, [endsAt]);

  return (
    <div aria-hidden="true" className="moon" style={{ "--set": moonSet(endsAt, now).toFixed(3) }}>
      <svg viewBox="0 0 48 48">
        <defs>
          <linearGradient id="moon-amber" x2="0" y2="1">
            <stop stopColor="#cfa055" />
            <stop offset="0.55" stopColor="#be8d42" />
            <stop offset="1" stopColor="#b8692f" />
          </linearGradient>
          <linearGradient id="moon-ember" x2="0" y2="1">
            <stop stopColor="#b8692f" />
            <stop offset="1" stopColor="#8a4423" />
          </linearGradient>
          <mask id="moon-shadow">
            <rect width="48" height="48" fill="white" />
            <circle cx="35" cy="12" r="20.5" fill="black" />
          </mask>
        </defs>
        <g mask="url(#moon-shadow)">
          <circle cx="23" cy="25" r="22" fill="url(#moon-amber)" />
          <circle cx="23" cy="25" r="22" fill="url(#moon-ember)" className="moon-ember" />
        </g>
      </svg>
    </div>
  );
}
