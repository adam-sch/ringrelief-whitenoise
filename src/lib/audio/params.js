import { MAX_FREQUENCY, MIN_FREQUENCY, RAMP_TIME_CONSTANT } from "./constants";

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * @param {number} value
 * @param {string} name used in the error message
 */
function assertFinite(value, name) {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number, got ${value}`);
  }
}

/**
 * Maps a 0–1 volume control position to a linear gain.
 *
 * Loudness is perceived roughly logarithmically, so a linear slider crowds all the
 * useful range into its bottom end. A cubic curve is a common approximation: it is
 * continuous, exactly 0 at 0, and gives about −18 dB at the midpoint.
 *
 * @param {number} volume 0–1; values outside the range are clamped
 * @returns {number} gain, 0–1
 */
export function volumeToGain(volume) {
  assertFinite(volume, "volume");
  return clamp(volume, 0, 1) ** 3;
}

/**
 * @param {number} db level change in decibels; 0 is no change
 * @returns {number} linear gain
 */
export function dbToGain(db) {
  assertFinite(db, "level");
  return 10 ** (db / 20);
}

/**
 * @param {number} frequency in Hz
 * @returns {number} the frequency clamped to the audible range
 */
export function clampFrequency(frequency) {
  assertFinite(frequency, "frequency");
  return clamp(frequency, MIN_FREQUENCY, MAX_FREQUENCY);
}

/**
 * Moves an AudioParam smoothly toward `value`. Use this instead of assigning
 * `param.value` on a playing node, which jumps instantly and clicks.
 *
 * @param {BaseAudioContext} context
 * @param {AudioParam} param
 * @param {number} value
 * @param {number} [timeConstant] seconds
 */
export function rampParam(context, param, value, timeConstant = RAMP_TIME_CONSTANT) {
  param.setTargetAtTime(value, context.currentTime, timeConstant);
}
