import { clamp } from "@/lib/audio/params";

/**
 * Where the scale's needle stands straight under the knob, it would now and then run through
 * the big number. So the number, with Detail and Undo, changes sides with the name. It does
 * that rarely: never for a small move, and never while the fine scale is dragged.
 *
 * @typedef {"left" | "right"} Side where the number is
 *
 * @typedef {object} Room
 * @property {number} width of the screen, px
 * @property {number} edge between the number and the side of the screen, px
 * @property {number} wide the number with its buttons, px
 */

/** The needle may come this close to the number while the finger is still down, px. */
const LIVE_PX = 24;
/** Once the finger is lifted there should be more air than that, px. */
const SETTLED_PX = 40;
/** The other side has to be better by this much, or the two would keep trading places, px. */
const BETTER_LIVE_PX = 12;
const BETTER_SETTLED_PX = 24;
/** How near a fine drag may push the needle to the number, and to the edge of the screen, px. */
const STOP_PX = 40;
const BRINK_PX = 26;

/** @param {Room} room @param {Side} side @returns {[number, number]} from and to, px */
function spot({ width, edge, wide }, side) {
  return side === "left" ? [edge, edge + wide] : [width - edge - wide, width - edge];
}

/** @param {Room} room @param {Side} side @param {number} needle @returns {number} px between them */
function air(room, side, needle) {
  const [from, to] = spot(room, side);
  return Math.max(from - needle, needle - to);
}

/**
 * @param {Room} room
 * @param {Side} side where the number is now
 * @param {number} needle px from the left
 * @param {boolean} settled no finger is down and nothing is moving
 * @returns {Side} where it should be
 */
export function chooseSide(room, side, needle, settled) {
  const other = side === "left" ? "right" : "left";
  const here = air(room, side, needle);
  if (here >= (settled ? SETTLED_PX : LIVE_PX)) return side;
  const gain = air(room, other, needle) - here;
  return gain < (settled ? BETTER_SETTLED_PX : BETTER_LIVE_PX) ? side : other;
}

/**
 * How far a fine drag may push the needle; after that the scale slides on under it.
 *
 * @param {Room} room
 * @param {Side | null} side where the number is, or null if it is not in the way
 * @param {number} needle where it is now; it never has to jump to get between the limits
 * @returns {[number, number]}
 */
export function needleLimits(room, side, needle) {
  let low = BRINK_PX;
  let high = room.width - BRINK_PX;
  if (side) {
    const [from, to] = spot(room, side);
    if (side === "left") low = Math.max(low, to + STOP_PX);
    else high = Math.min(high, from - STOP_PX);
  }
  return [Math.min(low, needle), Math.max(high, needle)];
}

/** @param {number} needle @param {[number, number]} limits */
export const within = (needle, [low, high]) => clamp(needle, low, high);
