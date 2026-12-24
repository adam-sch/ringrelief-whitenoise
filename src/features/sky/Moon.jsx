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
 * The moon, drawn behind Play and Pause. It breathes and rocks a little while something plays,
 * and over the last hour of the sleep timer it wanes and sinks: a clock that needs no
 * reading. Setting or cancelling a timer moves it there gently (the transitions in sky.css).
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
    <span aria-hidden="true" className="moon" style={{ "--set": moonSet(endsAt, now).toFixed(3) }}>
      <i className="moon-halo" />
      <i className="moon-disc">
        <i className="moon-shade" />
      </i>
      <i className="moon-rim" />
    </span>
  );
}
