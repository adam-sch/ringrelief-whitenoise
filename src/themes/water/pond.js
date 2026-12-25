import { Layer } from "../kit/layer";
import { clamp, hash, noise, noise2 } from "../kit/math";

const DEEP = ["#1d2b24", "#18241e", "#131d19", "#101815", "#0d1412", "#0b110f"];
const BAND = { water: "#202c26", edge: "#1a2620" };
const KEY = {
  lit: ["#64381b", "#7b4a24", "#905d2c", "#9f6b34"],
  out: ["#33231a", "#3b291c", "#46301f", "#503723"],
};
/** The knob's light, from its outer edge to its middle. */
const LIGHT = { dark: "#4a2c18", low: "#7a4422", warm: "#b0662f", bright: "#d08d43" };
const FAINT_LIGHT = {
  dark: "#4a2c18",
  low: "#4a2c18",
  warm: "#7a4422",
  bright: "#7a4422",
};
const MOONLIGHT = { dark: "#262a20", low: "#3a3725", warm: "#544a2f", bright: "#6b5c38" };

const dot = (g, x, y, width, color) => {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(width), 1);
};

/** Whether a dash of light would strike through a word. */
export const touchesWords = (words, x, y, long) =>
  words.some(
    (box) => x < box.right + 2 && x + long > box.left - 2 && y > box.top - 2 && y < box.bottom + 2,
  );

/** Where the water begins at `x`. */
export const bankAt = (shore, x) =>
  Math.round(shore - 2 + 1.6 * Math.sin(x / 23) + 1.6 * noise(x / 6, 13));

/**
 * The pond, from the shore to the lower edge. The valley lies in it upside down, so there is
 * something of it to see when the rows hide the rest.
 *
 * @param {import("./valley").Plan} plan
 * @param {number} height of the screen
 * @param {Layer} far the far hill
 * @param {Layer} near the near hill
 * @param {import("../scene-types").Box[]} words where words stand at the foot: no ripple there
 */
export function paintPond({ width, shore }, height, far, near, words) {
  const layer = new Layer(width, height);
  const seen = ({ pixels }, x, y) => pixels[y * width + x] !== 0;
  const banks = Array.from({ length: width }, (_, x) => bankAt(shore, x));
  const swell = new Float32Array(width);
  for (let y = shore - 6; y < height; y++) {
    const wave = Math.sin(y * 1.9) * 1.3 + Math.sin(y * 0.63) * 1.6;
    if (y === shore - 6 || y % 4 === 0) {
      for (let x = 0; x < width; x++) swell[x] = 0.5 * noise(x / 24, y >> 2);
    }
    for (let x = 0; x < width; x++) {
      const down = y - banks[x];
      if (down < 0) continue;
      let depth = 1 + down / 38 + swell[x];
      const up = Math.round(shore - 4 - down * 1.35);
      const from = clamp(Math.round(x + wave + Math.sin(x / 5 + y)), 0, width - 1);
      const strength = clamp(1.25 - down / 62, 0, 1);
      if (strength > 0 && up > 0) {
        if (seen(near, from, up)) depth += 1.1 * strength;
        else if (seen(far, from, up)) depth -= 0.75 * strength;
      }
      layer.ramp(x, y, DEEP, depth);
    }
  }
  for (let i = 0; i < width * (height - shore) * 0.0022; i++) {
    const y = shore + 2 + Math.round(hash(i + 60) ** 1.7 * (height - shore - 4));
    const x = hash(i * 9 + 4) * width;
    const long = 4 + Math.round(hash(i * 3) * 14);
    if (touchesWords(words, x, y, long)) continue;
    layer.rect(x, y, long, 1, y < shore + 34 ? "#1f2e27" : "#16211c");
  }
  for (let x = 0; x < width; x++) {
    const bank = banks[x];
    layer.put(x, bank - 2, hash(x + 31) > 0.6 ? "#2f4436" : "#1d2a22");
    layer.put(x, bank - 1, "#2f4436");
    layer.put(x, bank, "#0d1411");
    layer.put(x, bank + 1, "#0b110f");
    if (hash(x * 3 + 8) > 0.9) {
      layer.rect(x, bank - 1, 4, 2, "#3a4239");
      layer.rect(x + 1, bank - 2, 2, 1, "#4c5448");
      layer.rect(x, bank + 1, 4, 1, "#1b211d");
    }
  }
  return layer;
}

/** A flat band on the water, whole in the middle and broken into dashes above and below. */
export function bandLayer(width, height, color, edge) {
  const layer = new Layer(width, height);
  for (let y = 0; y < height; y++) {
    const out = Math.min(y, height - 1 - y);
    for (let x = 0; x < width; x++) {
      const dash = Math.floor((x + y * 7 + 3 * noise(x / 9, y)) / (4 + (y % 3)));
      if (out >= 2 || hash(dash * 3.7 + y * 11) > (out ? 0.35 : 0.72)) {
        layer.put(x, y, out < 2 ? edge : color);
      }
    }
  }
  return layer;
}

export const waterBand = (width, height) => bandLayer(width, height, BAND.water, BAND.edge);

/**
 * The moon's light on the rim of the Play key: a disc a little larger than the key, up and
 * to the left of it. The key itself is left out.
 */
export function rimLayer(radius, thick, isLit) {
  const layer = new Layer(radius * 2 + 12, radius * 2 + 12);
  const middle = radius + 6;
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const u = x + 0.5 - middle;
      const v = y + 0.5 - middle;
      const out = Math.hypot(u, v);
      if (out < radius - 1.2) continue;
      if (Math.hypot(u + thick * 0.7, v + thick * 0.7) <= radius + thick) {
        const shade = 3.1 - 0.9 * noise2(x / 4, y / 4, 6) - (out - radius) * 0.12;
        layer.ramp(x, y, isLit ? KEY.lit : KEY.out, shade, 0.3);
      } else if (out <= radius + 0.9) layer.put(x, y, "#33453a");
    }
  }
  return layer;
}

/**
 * Light on the water below a lamp, row by row: broken, a little wider with every row, and
 * swaying.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {number} x
 * @param {number} top
 * @param {number} bottom
 * @param {number} ticks
 * @param {{
 *   grown?: number,
 *   kind?: "bright" | "faint" | "moon",
 *   quiet?: import("../scene-types").Box[],
 * }} [options] `grown` is how much of it is there, from the shore down; it breaks off
 *   around the boxes of `quiet`
 */
export function drawLight(g, x, top, bottom, ticks, options = {}) {
  const { grown = 1, kind = "bright", quiet = [] } = options;
  const colors = { bright: LIGHT, faint: FAINT_LIGHT, moon: MOONLIGHT }[kind];
  const length = bottom - top;
  for (let j = 0; j <= length * grown; j++) {
    const y = top + j;
    const words = quiet.filter((box) => y >= box.top - 1 && y <= box.bottom + 1);
    /** One dash, or what words leave of it. */
    const dash = (from, long, shade) => {
      let pieces = [[Math.round(from), Math.round(from) + long]];
      for (const box of words) {
        const left = Math.floor(box.left) - 2;
        const right = Math.ceil(box.right) + 2;
        pieces = pieces.flatMap(([start, end]) => [
          [start, Math.min(end, left)],
          [Math.max(start, right), end],
        ]);
      }
      for (const [start, end] of pieces) {
        if (end > start) dot(g, start, y, end - start, colors[shade]);
      }
    };
    const down = j / length;
    const half = Math.max(1, Math.round(2.2 + 3.6 * down + 1.7 * Math.sin(y * 1.7 + ticks * 0.13)));
    const at = Math.round(x + Math.sin(y * 0.9 + ticks * 0.11) * (0.5 + 0.9 * down));
    if (hash(y * 3.3) > 0.24) dash(at - half, half * 2 + 1, "low");
    else dash(at - 1, 3, "dark");
    if (y % 3) dash(at - (half >> 1), (half >> 1) * 2 + 1, "warm");
    if ((y + Math.floor(ticks / 16)) % 4 === 1) dash(at, 2, "bright");
    const far = hash(y * 5.1 + Math.floor(ticks / 26 + hash(y) * 4) * 1.7);
    if (far > 0.62) {
      dash(at + (y & 1 ? 1 : -1) * (half + 3 + far * 5), 2 + Math.round(far * 2), "dark");
    }
  }
}

/** What is left of the light below the needle, above the numbers of the scale. */
export const drawTail = (g, x, y) => dot(g, x - 5, y, 11, LIGHT.dark);

/** The bar in hand once more, small and broken, right under the shore. */
export function drawBarOnWater(g, shore, from, to, width, colors, ticks) {
  const first = Math.max(0, Math.round(from));
  const last = Math.min(width, Math.round(to));
  colors.forEach((color, j) => {
    const sway = j ? Math.round(Math.sin(ticks * 0.05 + j)) : 0;
    for (let x = first; x < last;) {
      const long = 5 + Math.round(hash(x * 1.7 + j * 9) * 16);
      dot(g, x + sway, bankAt(shore, x) + 3 + j * 2, Math.min(long, last - x), color);
      x += long + 2 + Math.round(hash(x + j) * (3 + j * 5));
    }
  });
}

/** How long a ring is on its way, s. */
export const RING_S = 3.4;

/**
 * One slow ring. It only adds light, so it passes over the scale without hiding a mark.
 *
 * @param {CanvasRenderingContext2D} g in "lighter"
 * @param {{ x: number, y: number, age: number, warm: boolean, seed: number }} ring
 * @param {number} strength
 */
export function drawRing(g, { x, y, age, warm, seed }, strength) {
  const at = age / RING_S;
  const across = 5 + 58 * (1 - (1 - at) ** 2.2);
  const light = (1 - at) ** 1.1 * Math.min(1, at * 8) * strength;
  if (light < 0.02) return;
  g.globalAlpha = light;
  g.fillStyle = warm ? "#3a200e" : "#1b241d";
  const steps = Math.round(across * 3);
  let before = "";
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const left = Math.round(x + Math.cos(angle) * across);
    const top = Math.round(y + Math.sin(angle) * across * 0.27);
    const place = `${left},${top}`;
    if (place === before || hash(Math.floor(angle * 9) + seed) < 0.2) continue;
    before = place;
    g.fillRect(left, top, 2, 1);
  }
  g.globalAlpha = 1;
}
