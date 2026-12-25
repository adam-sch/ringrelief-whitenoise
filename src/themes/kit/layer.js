import { clamp } from "./math";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The dither pattern: a threshold between 0 and 1 for every art pixel. */
export const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** @type {Map<string, number>} */
const packed = new Map();

/** "#rrggbb" as one number in the byte order of a canvas. */
function pack(color) {
  let value = packed.get(color);
  if (value === undefined) {
    const rgb = parseInt(color.slice(1), 16);
    value = ((255 << 24) | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0;
    packed.set(color, value);
  }
  return value;
}

/**
 * A picture painted pixel by pixel, once: `kit.bake(layer)` turns it into an image that
 * can be drawn as often as needed. What isn't painted stays see-through. Colors are
 * "#rrggbb"; positions may be fractions and may lie outside.
 */
export class Layer {
  /** @param {number} width @param {number} height */
  constructor(width, height) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.pixels = new Uint32Array(this.width * this.height);
  }

  put(x, y, color) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.pixels[y * this.width + x] = pack(color);
  }

  rect(x, y, width, height, color) {
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) this.put(x + i, y + j, color);
    }
  }

  /**
   * One pixel of a gradient in few colors. Between two colors only a short band is dithered,
   * which keeps large areas calm.
   *
   * @param {number} x
   * @param {number} y
   * @param {readonly string[]} colors
   * @param {number} value 0 is the first color, 1 the second, and so on
   * @param {number} [soft] width of the dithered band, up to 1
   */
  ramp(x, y, colors, value, soft = 0.44) {
    const at = clamp(value, 0, colors.length - 1.001);
    const index = Math.floor(at);
    const share = clamp((at - index - 0.5) / soft + 0.5, 0, 1);
    this.put(x, y, colors[share > dither(Math.floor(x), Math.floor(y)) ? index + 1 : index]);
  }
}
