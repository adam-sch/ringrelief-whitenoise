import { clamp, mix, noise } from "./math";

/*
 * The shapes of the app's icon (src/app/icon.svg), so that every valley grows out of it.
 * The icon is 120 units wide; its two hills are these curves, and its moon is a disc of 28
 * with a bite of 26, set 14 to the right and 16 up.
 */
const BACK = [0, 92, 30, 74, 52, 80, 72, 90, 92, 100, 110, 84, 120, 80];
const FRONT = [0, 104, 26, 92, 60, 96, 84, 104, 108, 112, 112, 100, 120, 98];

/** The height of a chain of Bézier curves at every unit of its width. */
function heights(points) {
  const found = new Float32Array(121);
  for (let start = 0; start + 7 < points.length; start += 6) {
    for (let i = 0; i <= 400; i++) {
      const t = i / 400;
      const u = 1 - t;
      const along = (axis) =>
        u ** 3 * points[start + axis] +
        3 * u * u * t * points[start + 2 + axis] +
        3 * u * t * t * points[start + 4 + axis] +
        t ** 3 * points[start + 6 + axis];
      found[Math.round(along(0))] = along(1);
    }
  }
  return found;
}

function hill(line, at) {
  const x = clamp(at, 0, 1) * 119.99;
  const left = Math.floor(x);
  return mix(line[left], line[left + 1], x - left);
}

const backLine = heights(BACK);
const frontLine = heights(FRONT);

/**
 * The far hill of the logo: how far down its edge lies at `at` (0 left, 1 right), in units
 * of the icon. It runs between about 80 and 92; smaller is higher.
 */
export const backHill = (at) => hill(backLine, at);

/** The near hill, between about 95 and 105. */
export const frontHill = (at) => hill(frontLine, at);

/**
 * Paints the logo's crescent, with a few darker seas.
 *
 * @param {import("./layer").Layer} layer
 * @param {number} x its middle
 * @param {number} y
 * @param {number} radius
 * @param {readonly string[]} colors dark to light, four of them
 */
export function paintMoon(layer, x, y, radius, colors) {
  for (let j = -radius; j <= radius; j++) {
    for (let i = -radius; i <= radius; i++) {
      const u = i / radius;
      const v = j / radius;
      if (Math.hypot(u, v) > 1.01 || Math.hypot(u - 14 / 28, v + 16 / 28) < 26 / 28) continue;
      const shade = 2.9 - 0.9 * Math.max(0, u * 0.5 + v * 0.6 + 0.1) - 0.3 * Math.hypot(u, v);
      layer.ramp(x + i, y + j, colors, shade - 0.8 * (noise(i / 4 + j / 7, 3) > 0.62), 0.3);
    }
  }
}
