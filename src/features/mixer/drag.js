/**
 * How a finger sets a value on a thread, the rail and the fine scale. Sideways moves the
 * value by the distance dragged, wherever the finger lands; up or down belongs to the page.
 */

/** How far a finger moves, px, before it is clear which way it is going. */
export const LOCK_PX = 11;

/** A drag is at least this many times more sideways than up or down. */
export const SIDEWAYS = 1.5;

/** Past this distance a touch that isn't a drag won't become one any more, px. */
export const GIVE_UP_PX = 24;

/** A drag that turns into a scroll before it has gone this far sideways is undone, px. */
export const SCROLL_AFTER_ALL_PX = 40;

/**
 * Lifting a finger rolls it a few px, which would undo a careful setting. If the last `ms`
 * went no further than `within` px, the value from before them counts.
 */
export const LIFT = Object.freeze({ ms: 110, within: 8 });

/**
 * @param {number} dx
 * @param {number} dy
 * @returns {"waiting" | "drag" | "other"}
 */
export function readDirection(dx, dy) {
  const distance = Math.hypot(dx, dy);
  if (distance < LOCK_PX) return "waiting";
  if (Math.abs(dx) > SIDEWAYS * Math.abs(dy)) return "drag";
  return distance > GIVE_UP_PX ? "other" : "waiting";
}

/**
 * @param {number} dx
 * @param {number} dy
 * @param {number} farthest the most `dx` has been in this drag
 */
export function isScrollAfterAll(dx, dy, farthest) {
  return farthest < SCROLL_AFTER_ALL_PX && Math.abs(dy) > GIVE_UP_PX && Math.abs(dy) > Math.abs(dx);
}

/**
 * @typedef {{ time: number, x: number, value: number }} TrailPoint
 *
 * @param {readonly TrailPoint[]} trail where the finger was and the value it gave, in order
 * @param {number} time when it was lifted, ms
 * @returns {number} the value it was set to
 */
export function valueAtLift(trail, time) {
  const last = trail.at(-1);
  const since = trail.findLastIndex((point) => point.time <= time - LIFT.ms);
  if (since === -1) return last.value;
  const rest = trail[since];
  const still = trail.slice(since).every(({ x }) => Math.abs(x - rest.x) <= LIFT.within);
  return still ? rest.value : last.value;
}
