import { dither, Layer } from "./layer";
import { clamp, hash, noise } from "./math";

/**
 * Paints a pine.
 *
 * @param {Layer} layer
 * @param {number} x its trunk
 * @param {number} base where it stands
 * @param {number} height
 * @param {readonly [string, string, string]} colors dark, middle and lit
 * @param {{ seed?: number, light?: -1 | 1, trunk?: boolean }} [options] `light` is the side
 *   the light comes from: -1 left, 1 right
 */
export function paintPine(layer, x, base, height, colors, options = {}) {
  const { seed = 0, light = 1, trunk = true } = options;
  const [dark, middle, lit] = colors;
  x = Math.round(x);
  base = Math.round(base);
  height = Math.round(height);
  const tiers = clamp(Math.round(height / 7), 3, 13);
  if (trunk) {
    const thick = Math.max(1, Math.round(height / 34));
    layer.rect(x - (thick >> 1), base - 3, thick, Math.max(4, Math.round(height / 16)) + 2, dark);
  }
  for (let tier = tiers - 1; tier >= 0; tier--) {
    const down = (tier + 1) / tiers;
    const foot = base - height + Math.round(height * 0.985 * (0.06 + 0.94 * down));
    const tall = Math.round((height / tiers) * 1.75);
    const reach = (salt) =>
      Math.max(1, height * 0.235 * down ** 0.86 * (0.82 + 0.3 * hash(seed + tier * salt)));
    const left = reach(7);
    const right = reach(11);
    for (let i = -Math.round(left); i <= Math.round(right); i++) {
      const width = i < 0 ? left : right;
      const out = Math.abs(i) / (width + 0.5);
      const top = foot - tall + Math.round(tall * out ** 0.8 * 0.86);
      const tooth =
        height > 26
          ? [0, 1, 2, 0, -1][(((i + seed + tier * 3) % 5) + 5) % 5]
          : (i + seed + tier) & 1;
      const bottom = foot - Math.round(out * height * 0.012) - 1 + tooth;
      const facing = (i * light) / width;
      for (let y = Math.max(top, base - height); y <= bottom; y++) {
        let color = middle;
        if (
          y > bottom - (height > 50 ? 2 : 1) &&
          facing > -0.15 &&
          hash(seed + i * 3 + tier) > 0.25
        ) {
          color = lit;
        } else if ((y < top + tall * 0.32 && out < 0.7) || facing < -0.55) {
          color = dark;
        }
        layer.put(x + i, y, color);
      }
    }
  }
  const tip = Math.round(height / 28);
  layer.rect(x, base - height - tip, 1, tip + 2, middle);
}

/**
 * A long, thin cloud.
 *
 * @param {number} width
 * @param {readonly [string, string, string]} colors its top, its middle and its lit lower edge
 * @param {number} [seed]
 */
export function cloudLayer(width, [top, middle, low], seed = 0) {
  const layer = new Layer(width, 9);
  for (let x = 0; x < layer.width; x++) {
    const full = Math.sin((x / layer.width) * Math.PI) ** 0.6;
    if (full < 0.2) continue;
    const from = Math.round(4.5 - full * (1 + 3 * noise(x / 9, seed)));
    const to = Math.round(4.5 + full * (0.5 + 2.5 * noise(x / 14, seed + 3)));
    for (let y = from; y <= to; y++) {
      layer.put(x, y, y >= to - (full > 0.6 ? 1 : 0) ? low : y === from ? top : middle);
    }
  }
  return layer;
}

/** For each picture of the flame, its three tongues: where it stands, how tall, how far it leans. */
const FLAMES = [
  [
    [-0.24, 0.6, -0.1],
    [0.02, 1, 0.1],
    [0.26, 0.5, 0.12],
  ],
  [
    [-0.25, 0.7, -0.04],
    [0.03, 0.94, -0.06],
    [0.25, 0.6, 0.16],
  ],
  [
    [-0.23, 0.55, -0.14],
    [0, 0.98, -0.12],
    [0.27, 0.68, 0.06],
  ],
  [
    [-0.26, 0.64, -0.02],
    [0.02, 0.92, 0.06],
    [0.24, 0.46, 0.18],
  ],
];

/** How many pictures of the flame there are; two or three a second is a calm fire. */
export const FLAME_PICTURES = FLAMES.length;

/**
 * A flame; its foot is at the bottom, in the middle.
 *
 * @param {number} height
 * @param {number} picture 0 up to FLAME_PICTURES
 * @param {readonly [string, string, string]} colors outside to inside
 */
export function flameLayer(height, picture, colors) {
  height = Math.round(height);
  const layer = new Layer(Math.round(height * 0.86) + 6, height);
  const middle = layer.width / 2 - 0.5;
  const inside = (x, y, size) =>
    FLAMES[picture].some(([stands, tall, leans]) => {
      const up = (height - y) / (height * tall * (0.3 + 0.7 * size));
      if (up < 0 || up > 1) return false;
      const taper = Math.min(1, 0.72 + up * 1.3) * Math.min(1, (1 - up) * 1.55) ** 0.9;
      const at = middle + stands * height * 0.72 * (0.5 + 0.5 * size) + leans * height * up * up;
      return Math.abs(x - at) <= height * 0.2 * size * taper + 0.3;
    });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const size = [0.42, 0.74, 1].findIndex((part) => inside(x, y + 0.5, part));
      if (size >= 0) layer.put(x, y, colors[2 - size]);
    }
  }
  return layer;
}

/**
 * A round pool of light in dithered steps. Draw it with
 * `g.globalCompositeOperation = "lighter"`, so that it adds to what is there, and set
 * `g.globalAlpha` for its strength.
 *
 * @param {number} radius
 * @param {{ flat?: number, light?: readonly [number, number, number] }} [options] `flat`
 *   below 1 presses it down, as light on the ground; `light` is what one of its three steps
 *   adds to red, green and blue
 */
export function glowLayer(radius, { flat = 1, light = [17, 9, 3] } = {}) {
  const across = Math.max(2, Math.round(radius));
  const down = Math.max(2, Math.round(radius * flat));
  const layer = new Layer(across * 2, down * 2);
  const colors = [1, 2, 3, 4].map(
    (n) => "#" + light.map((part) => (part * n).toString(16).padStart(2, "0")).join(""),
  );
  for (let y = 0; y < down * 2; y++) {
    for (let x = 0; x < across * 2; x++) {
      const near = 1 - Math.hypot((x - across + 0.5) / across, (y - down + 0.5) / down);
      const steps = near * 3.4;
      if (steps <= 0) continue;
      const n = Math.floor(steps) + (steps % 1 > dither(x, y) ? 1 : 0);
      if (n) layer.put(x, y, colors[n - 1]);
    }
  }
  return layer;
}
