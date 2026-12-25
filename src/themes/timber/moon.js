import { Layer } from "../kit/layer";
import { clamp, noise } from "../kit/math";

/** Its seas: x, y and radius, in parts of its own radius. */
const SEAS = [
  [-0.32, -0.28, 0.34],
  [0.08, 0.05, 0.3],
  [-0.5, 0.28, 0.16],
  [0.42, 0.34, 0.2],
  [-0.05, 0.62, 0.12],
];

/**
 * The logo's crescent, a disc of 28 with one of 26 taken out at 14 right and 16 up. Larger
 * than the one of the kit usually is, so it has round seas.
 *
 * @param {number} r its radius
 * @param {readonly string[]} colors dark to light, four of them
 */
export function moonLayer(r, colors) {
  const layer = new Layer(r * 2 + 1, r * 2 + 1);
  for (let y = 0; y <= r * 2; y++) {
    for (let x = 0; x <= r * 2; x++) {
      const u = (x - r) / r;
      const v = (y - r) / r;
      const out = Math.hypot(u, v);
      if (out > 1.01 || Math.hypot(u - 14 / 28, v + 16 / 28) < 26 / 28) continue;
      let shade = 2.9 - 1.5 * Math.max(0, u * 0.6 + v * 0.75 + 0.15) - 0.3 * out;
      for (const [a, b, size] of SEAS) {
        const shore = size * (0.8 + 0.5 * noise(Math.atan2(v - b, u - a) * 2 + 9, a * 40));
        shade -= 0.75 * clamp((shore - Math.hypot((u - a) * 0.85, v - b)) * r * 0.35, 0, 1);
      }
      layer.ramp(x, y, colors, shade, 0.22);
    }
  }
  return layer;
}
