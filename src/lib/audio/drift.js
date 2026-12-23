import { DRIFT_RANGE_DB, DRIFT_SHAPE } from "./constants";
import { dbToGain, rampParam } from "./params";

/**
 * @param {number} depth
 * @returns {{ min: number, max: number }} how far levels move, in dB from the set volume.
 *   A deeper drift only gets quieter: it never rises further than the original does.
 */
export function driftRange(depth) {
  return { min: DRIFT_RANGE_DB.min * depth, max: DRIFT_RANGE_DB.max * Math.min(depth, 1) };
}

/**
 * Gentle drift: every few seconds each sound glides to a slightly different level, so a
 * long session doesn't sound frozen. Levels only ever move a little, mostly down, and
 * slowly enough not to draw attention. Each sound moves on its own.
 *
 * It only runs while the engine is playing; while paused, levels stay where they are.
 * Everything about how drift sounds is in this file and its `DRIFT_*` constants.
 *
 * @typedef {object} DriftShape
 * @property {number} depth how far levels move, see `driftRange`; 1 is `DRIFT_RANGE_DB`
 * @property {number} seconds between changes; the glide takes most of that time
 * @property {number} sides how far sounds also wander left and right, 0 (not at all) to 1
 *
 * @typedef {object} DriftTarget one sound
 * @property {AudioParam} level
 * @property {boolean} steady left out of the drift
 * @property {number} side its balance offset now, −1 to 1
 * @property {(side: number, timeConstant: number) => void} setSide
 *
 * @param {object} options
 * @param {() => BaseAudioContext} options.getContext
 * @param {() => Iterable<DriftTarget>} options.getTargets every sound that is on now
 * @param {() => number} [options.random] injectable for tests
 */
export function createDrift({ getContext, getTargets, random = Math.random }) {
  let enabled = false;
  let playing = false;
  /** @type {DriftShape} */
  let shape = DRIFT_SHAPE;
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;

  function step() {
    const context = getContext();
    const timeConstant = shape.seconds / 2;
    const { min, max } = driftRange(shape.depth);
    for (const target of getTargets()) {
      if (target.steady) continue;
      rampParam(context, target.level, dbToGain(min + random() * (max - min)), timeConstant);
      if (shape.sides > 0) {
        target.setSide((random() * 2 - 1) * shape.sides, timeConstant);
      }
    }
  }

  /** Brings a sound back to its own level and place. @param {DriftTarget} target */
  function settle(target) {
    const timeConstant = DRIFT_SHAPE.seconds / 8;
    rampParam(getContext(), target.level, 1, timeConstant);
    settleSide(target, timeConstant);
  }

  /**
   * @param {DriftTarget} target
   * @param {number} timeConstant
   */
  function settleSide(target, timeConstant) {
    if (target.side !== 0) target.setSide(0, timeConstant);
  }

  /** Runs the timer exactly while drift is on and the engine is playing. */
  function updateTimer() {
    if (enabled && playing) {
      timer ??= setInterval(step, shape.seconds * 1000);
    } else {
      stopTimer();
    }
  }

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  return {
    /** @param {boolean} value off returns every sound to its set volume */
    setEnabled(value) {
      if (value === enabled) return;
      requireReady();
      enabled = value;
      updateTimer();
      if (!enabled) {
        for (const target of getTargets()) settle(target);
      }
    },
    /** @param {DriftShape} next takes effect with the next change of level */
    setShape(next) {
      const { depth, seconds, sides } = next;
      if (depth === shape.depth && seconds === shape.seconds && sides === shape.sides) return;
      const paceChanged = seconds !== shape.seconds;
      const sidesOff = sides === 0 && shape.sides > 0;
      shape = { depth, seconds, sides };
      if (paceChanged) {
        stopTimer();
        updateTimer();
      }
      if (sidesOff) {
        for (const target of getTargets()) settleSide(target, DRIFT_SHAPE.seconds / 8);
      }
    },
    /** Call when a sound becomes steady. */
    settle,
    /** @param {boolean} value whether the engine is playing */
    setPlaying(value) {
      playing = value;
      updateTimer();
    },
    /** Stops for good, e.g. when the engine is disposed. */
    reset() {
      enabled = false;
      playing = false;
      shape = DRIFT_SHAPE;
      updateTimer();
    },
  };

  /** Throws when there is no audio context yet. */
  function requireReady() {
    getContext();
  }
}
