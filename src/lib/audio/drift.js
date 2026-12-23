import { DRIFT_RANGE_DB, DRIFT_STEP_MS, DRIFT_TIME_CONSTANT } from "./constants";
import { rampParam } from "./params";

/**
 * Gentle drift: every few seconds each sound glides to a slightly different level, so a
 * long session doesn't sound frozen. Levels only ever move a little, mostly down, and
 * slowly enough not to draw attention. Each sound moves on its own.
 *
 * It only runs while the engine is playing; while paused, levels stay where they are.
 * Everything about how drift sounds is in this file and its `DRIFT_*` constants.
 *
 * @param {object} options
 * @param {() => BaseAudioContext} options.getContext
 * @param {() => Iterable<AudioParam>} options.getLevels the drift gain of every sound that
 *   is on now
 * @param {() => number} [options.random] injectable for tests
 */
export function createDrift({ getContext, getLevels, random = Math.random }) {
  let enabled = false;
  let playing = false;
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;

  function step() {
    const context = getContext();
    for (const level of getLevels()) {
      const db = DRIFT_RANGE_DB.min + random() * (DRIFT_RANGE_DB.max - DRIFT_RANGE_DB.min);
      rampParam(context, level, 10 ** (db / 20), DRIFT_TIME_CONSTANT);
    }
  }

  /** Runs the timer exactly while drift is on and the engine is playing. */
  function updateTimer() {
    if (enabled && playing) {
      timer ??= setInterval(step, DRIFT_STEP_MS);
    } else {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    /** @param {boolean} value off returns every sound to its set volume */
    setEnabled(value) {
      if (value === enabled) return;
      const context = getContext();
      enabled = value;
      updateTimer();
      if (!enabled) {
        for (const level of getLevels()) {
          rampParam(context, level, 1, DRIFT_TIME_CONSTANT / 4);
        }
      }
    },
    /** @param {boolean} value whether the engine is playing */
    setPlaying(value) {
      playing = value;
      updateTimer();
    },
    /** Stops for good, e.g. when the engine is disposed. */
    reset() {
      enabled = false;
      playing = false;
      updateTimer();
    },
  };
}
