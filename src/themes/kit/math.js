/** Small numbers for pictures. All of it is repeatable: the same input gives the same picture. */

/** @param {number} value @param {number} min @param {number} max */
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** From `a` (at 0) to `b` (at 1). */
export const mix = (a, b, at) => a + (b - a) * at;

/** 0 to 1 with a soft start and end. */
export const ease = (at) => at * at * (3 - 2 * at);

/**
 * Moves a value toward its goal at a pace that doesn't depend on how often it is called.
 *
 * @param {number} value
 * @param {number} goal
 * @param {number} step seconds since the last call (`frame.step`)
 * @param {number} pace seconds until about two thirds of the way is done
 */
export const approach = (value, goal, step, pace) => goal + (value - goal) * Math.exp(-step / pace);

/** A number from 0 to 1 that looks random but is always the same for the same `n`. */
export function hash(n) {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** Smooth noise along a line, 0 to 1. Another `seed` is another line. */
export function noise(x, seed = 0) {
  const cell = Math.floor(x);
  return mix(hash(cell + seed * 57), hash(cell + 1 + seed * 57), ease(x - cell));
}

/** Smooth noise over an area, 0 to 1. */
export function noise2(x, y, seed = 0) {
  const row = Math.floor(y);
  return mix(
    noise(x + row * 17.3, seed + row * 3),
    noise(x + (row + 1) * 17.3, seed + (row + 1) * 3),
    ease(y - row),
  );
}
