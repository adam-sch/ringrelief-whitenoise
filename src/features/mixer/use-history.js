import { useRef, useState } from "react";

/** How many steps back each value keeps. */
const MAX_STEPS = 30;

/** Key presses closer together than this are one step back, ms. */
const SAME_STEP_MS = 1200;

/**
 * @typedef {{ past: number[], future: number[] }} Steps
 * @type {Steps}
 */
const NO_STEPS = Object.freeze({ past: [], future: [] });

/**
 * Steps back and forward for every value separately, so undoing one sound never touches
 * another. Kept for this visit only.
 *
 * @param {number} epoch when it changes (another mix was loaded), all steps are forgotten
 */
export function useHistory(epoch) {
  const [history, setHistory] = useState({
    epoch,
    steps: /** @type {Record<string, Steps>} */ ({}),
  });
  const lastPress = useRef({ key: "", time: 0 });
  const all = history.epoch === epoch ? history.steps : {};

  /** @param {string} key @param {Steps} steps */
  const store = (key, steps) => setHistory({ epoch, steps: { ...all, [key]: steps } });

  return {
    /** @param {string} key */
    stepsOf: (key) => all[key] ?? NO_STEPS,
    /**
     * @param {string} key
     * @param {number} from the value before a change
     */
    record(key, from) {
      lastPress.current.key = "";
      const { past } = all[key] ?? NO_STEPS;
      store(key, { past: [...past, from].slice(-MAX_STEPS), future: [] });
    },
    /** Like `record`, but a run of quick presses counts as one change. */
    recordPress(key, from) {
      const time = Date.now();
      const sameRun = lastPress.current.key === key && time - lastPress.current.time < SAME_STEP_MS;
      if (!sameRun) this.record(key, from);
      lastPress.current = { key, time };
    },
    /**
     * @param {string} key
     * @param {number} now
     * @returns {number | undefined} the value to go back to
     */
    undo(key, now) {
      const { past, future } = all[key] ?? NO_STEPS;
      if (past.length === 0) return undefined;
      store(key, { past: past.slice(0, -1), future: [...future, now] });
      return past.at(-1);
    },
    /** @param {string} key @param {number} now @returns {number | undefined} */
    redo(key, now) {
      const { past, future } = all[key] ?? NO_STEPS;
      if (future.length === 0) return undefined;
      store(key, { past: [...past, now], future: future.slice(0, -1) });
      return future.at(-1);
    },
  };
}
