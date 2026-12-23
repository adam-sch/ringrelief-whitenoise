import { clamp } from "@/lib/audio/params";

/**
 * How a drag turns into a value. Dragging is relative: the value moves by the distance
 * dragged, from wherever the finger lands, so touching a slider never makes it jump.
 */

/** Horizontal travel, in px, before a touch counts as a drag and not a tap or a scroll. */
export const DRAG_START_PX = 8;

/**
 * Moving the finger away from the slider, up or down, makes the same drag finer. Listed
 * from far to near; `from` is the distance in px from where the touch started.
 */
export const PRECISIONS = Object.freeze([
  { from: 130, precision: 20 },
  { from: 50, precision: 5 },
  { from: 0, precision: 1 },
]);

/**
 * @param {number} dy vertical distance from where the touch started, px
 * @returns {number} how many times finer than a plain drag
 */
export function precisionAt(dy) {
  return PRECISIONS.find(({ from }) => Math.abs(dy) >= from).precision;
}

/**
 * Whether a touch has become a horizontal drag. A mostly vertical one is a page scroll.
 *
 * @param {number} dx
 * @param {number} dy
 */
export function isDrag(dx, dy) {
  return Math.abs(dx) >= DRAG_START_PX && Math.abs(dx) > Math.abs(dy);
}

/**
 * @param {object} drag
 * @param {number} drag.value before this movement; not rounded, so slow drags add up
 * @param {number} drag.dx px moved
 * @param {number} drag.travel px that cover the whole range at precision 1
 * @param {number} drag.min
 * @param {number} drag.max
 * @param {number} drag.precision
 * @returns {number}
 */
export function dragValue({ value, dx, travel, min, max, precision }) {
  return clamp(value + ((dx / travel) * (max - min)) / precision, min, max);
}

/**
 * @param {number} value
 * @param {number} step
 * @returns {number} the nearest multiple of the step, without floating-point residue
 */
export function roundToStep(value, step) {
  return Number((Math.round(value / step) * step).toFixed(6));
}
