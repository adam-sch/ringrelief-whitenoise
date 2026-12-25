/** `--ease-room` in globals.css: how a bar opens and closes. */
const [X1, Y1, X2, Y2] = [0.35, 0.05, 0.2, 1];

const curve = (t, first, second) =>
  3 * (1 - t) ** 2 * t * first + 3 * (1 - t) * t * t * second + t ** 3;

/**
 * How far a bar has opened, so that the keeper rides on its edge.
 *
 * @param {number} at the part of the time that has passed; more than 1 is the end
 * @returns {number} 0 to 1
 */
export function alongRoom(at) {
  if (at <= 0) return 0;
  if (at >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2;
    if (curve(middle, X1, X2) < at) low = middle;
    else high = middle;
  }
  return curve(low, Y1, Y2);
}
