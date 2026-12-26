import { useEffect, useEffectEvent, useState } from "react";
import { SCALES } from "./scales";
import { timeLeft } from "./sleep-timer";

/** Keys and the wheel set the timer once they rest this long, not at every step on the way. */
export const SETTLE_MS = 400;

/**
 * @param {import("./sleep-timer").SleepTimer | null} timer
 * @returns {number} whole minutes, as its bar can show them
 */
const minutesLeft = (timer) =>
  Math.min(SCALES.timer.max, Math.ceil(timeLeft(timer, Date.now()) / 60_000));

/**
 * The sleep timer as a value that a bar can set. While a finger or a key is still choosing,
 * the timer itself goes on as it was.
 *
 * @param {object} options
 * @param {boolean} options.shown whether its bar can be seen
 * @param {boolean} options.dragging
 * @param {import("./sleep-timer").SleepTimer | null} options.timer null when off
 * @param {(minutes: number) => void} options.onStart
 * @param {() => void} options.onCancel
 */
export function useTimerSetting({ shown, dragging, timer, onStart, onCancel }) {
  const [left, setLeft] = useState(() => minutesLeft(timer));
  /** Minutes on the bar that are not the timer's yet. */
  const [draft, setDraft] = useState(/** @type {number | null} */ (null));

  // Every second, but only a new minute renders anything.
  useEffect(() => {
    if (!shown) return;
    const look = () => setLeft(minutesLeft(timer));
    look();
    const interval = setInterval(look, 1000);
    return () => clearInterval(interval);
  }, [shown, timer]);

  /** @param {number} minutes */
  function set(minutes) {
    if (minutes > 0) onStart(minutes);
    else onCancel();
    setLeft(minutes);
    setDraft(null);
  }

  const settle = useEffectEvent((/** @type {number} */ minutes) => {
    // Back where it was: the timer goes on as it is, rather than starting over.
    if (minutes === left) setDraft(null);
    else set(minutes);
  });
  useEffect(() => {
    if (draft === null || dragging) return;
    const settling = setTimeout(() => settle(draft), SETTLE_MS);
    return () => clearTimeout(settling);
  }, [draft, dragging]);

  return { minutes: draft ?? left, set, setDraft };
}
