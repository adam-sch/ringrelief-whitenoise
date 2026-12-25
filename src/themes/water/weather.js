import { dither, Layer } from "../kit/layer";
import { hash, noise } from "../kit/math";

/** A bank of mist: where noise plays, the valley fills with it. */
export function mistLayer(width, height) {
  const layer = new Layer(width, height + 6);
  const middle = height / 2 + 3;
  for (let x = 0; x < layer.width; x++) {
    const at = x / layer.width;
    const out = Math.abs(at - 0.46) / (at > 0.46 ? 0.54 : 0.46);
    const half = (height / 2) * (1 - out ** 1.6) * (0.72 + 0.5 * noise(x / 19, width + height));
    const center = middle + (noise(x / 26, height) - 0.5) * 2.4;
    for (let y = 0; y < layer.height; y++) {
      const inside = half - Math.abs(y - center);
      if (inside > 0.6 || (inside > -1.4 && (inside + 1.4) / 2 > dither(x, y))) {
        layer.put(x, y, "#2a332c");
      }
    }
  }
  return layer;
}

/** From, to, middle, how far it bulges up and down, its colors and its seed. */
const SHEETS = [
  [0.3, 0.86, 8, 4, 2, "#27312b", "#343f37", "#3f3425", 2],
  [0.12, 0.7, 13, 4, 2.4, "#242e28", "#313c34", "#4a3824", 5],
  [0.4, 1, 16, 5, 2.4, "#202924", "#2c362f", "#362d21", 8],
  [0, 0.78, 21, 4, 2.2, "#1c2520", "#28322b", "#453422", 11],
];

/** A rain cloud: long flat sheets over each other. */
export function rainCloudLayer(width) {
  const layer = new Layer(width, 28);
  for (const [from, to, middle, up, down, color, top, low, seed] of SHEETS) {
    for (let x = Math.round(from * width); x < to * width; x++) {
      const full = Math.sin(((x / width - from) / (to - from)) * Math.PI) ** 0.5;
      if (!(full >= 0.22)) continue;
      const first = Math.round(middle - full * (1 + up * noise(x / 8, seed)));
      const last = Math.round(middle + full * (0.5 + down * noise(x / 13, seed + 3)));
      for (let y = first; y <= last; y++) {
        layer.put(x, y, y === last && full > 0.5 ? low : y === first ? top : color);
      }
    }
  }
  return layer;
}

/**
 * Rain between the cloud and the shore. A drop is a short streak; each falls at its own pace
 * and comes down somewhere else the next time.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {import("./valley").Plan} plan
 * @param {number} amount 0 to 1
 * @param {{ x: number, y: number, width: number }} cloud
 * @param {number} ticks
 * @param {(x: number, y: number) => boolean} isHidden
 */
export function drawRain(g, { width, shore, hut }, amount, cloud, ticks, isHidden) {
  const count = Math.round((18 + amount * 44) * (0.5 + width / 400));
  for (let i = 0; i < count; i++) {
    const land = shore - 3 - 16 * hash(i * 3.1);
    const path = Math.max(1, land - cloud.y);
    const fallen = hash(i * 7.7) * path + ticks * (1.1 + (i % 4) * 0.2);
    const turn = Math.floor(fallen / path);
    const y = cloud.y + (fallen % path);
    const x = hash(i * 1.3 + turn * 5.9) * (width + 30) - (y - cloud.y) * 0.1;
    if (y < cloud.y + 8 && Math.abs(x - cloud.x) > cloud.width * 0.4) continue;
    if (x > hut.x - 3 && x < hut.x + 39 && y > hut.y - 26) continue;
    if (isHidden(x, y)) continue;
    g.fillStyle = i % 3 ? "#304a42" : "#426055";
    g.fillRect(Math.round(x), Math.round(y), 1, 3 + (i % 3));
  }
}
