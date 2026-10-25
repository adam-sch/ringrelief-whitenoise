import { clamp } from "./params";

/**
 * Pitch is perceived logarithmically (each octave doubles the frequency), so pitch
 * controls map their position to frequency on a log scale. On a linear scale, the
 * low octaves would be crammed into a sliver at one end.
 */

/**
 * @param {number} position 0–1
 * @param {number} min Hz at position 0
 * @param {number} max Hz at position 1
 * @returns {number} Hz
 */
export function positionToFrequency(position, min, max) {
  return min * (max / min) ** clamp(position, 0, 1);
}

/**
 * Inverse of {@link positionToFrequency}.
 *
 * @param {number} frequency Hz
 * @param {number} min
 * @param {number} max
 * @returns {number} position, 0–1
 */
export function frequencyToPosition(frequency, min, max) {
  return clamp(Math.log(frequency / min) / Math.log(max / min), 0, 1);
}

/**
 * Shifts a frequency by a musical interval. 100 cents = one semitone, 1200 = an octave.
 *
 * @param {number} frequency Hz
 * @param {number} cents may be negative
 */
export function shiftByCents(frequency, cents) {
  return frequency * 2 ** (cents / 1200);
}
