/**
 * Draws the two cloud bands of the night sky (sky.css): long, thin clouds out of layered
 * noise, dark sage above and lit warm from below. They repeat sideways without a seam.
 * They are pictures and not CSS or SVG filters so that a phone only has to move them.
 *
 *   node src/features/sky/make-clouds.mjs    # needs ffmpeg with libwebp
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const WIDTH = 900;
const HEIGHT = 240;

const BANDS = [
  // High and far: thin streaks.
  { file: "clouds-far.webp", seed: 7, across: 4, down: 10, cover: 0.47, depth: 14, haze: 0.8 },
  // Lower and nearer: fuller, with a warmer edge.
  { file: "clouds-near.webp", seed: 41, across: 4, down: 6, cover: 0.46, depth: 22, haze: 0.9 },
];

const BODY = [74, 86, 74];
const LIT = [204, 122, 62];
const PALE = [176, 170, 148];

/** Even random numbers in 0–1 for a point on a grid. */
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (from, to, value) => smooth(Math.min(1, Math.max(0, (value - from) / (to - from))));

/** Noise that repeats every `period` cells sideways. */
function noise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const at = (i, j) => hash((((x0 + i) % period) + period) % period, y0 + j, seed);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  return mix(mix(at(0, 0), at(1, 0), tx), mix(at(0, 1), at(1, 1), tx), ty);
}

/** Layers of noise, each finer and fainter. u and v run from 0 to 1. */
function layers(u, v, across, down, seed) {
  let sum = 0;
  let weight = 0.5;
  for (let octave = 0; octave < 6; octave++) {
    const scale = 2 ** octave;
    sum += weight * noise(u * across * scale, v * down * scale, across * scale, seed + octave);
    weight /= 2;
  }
  return sum;
}

for (const { file, seed, across, down, cover, depth, haze } of BANDS) {
  const density = new Float32Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const u = x / WIDTH;
      const v = y / HEIGHT;
      // Bending the noise with more noise turns blobs into drawn-out wisps.
      const bend = layers(u, v, across, 2, seed + 50) - 0.5;
      const value = layers(u + bend * 0.12, v + bend * 0.35, across, down, seed);
      const edge = ramp(0, 0.35, v) * ramp(1, 0.6, v); // nothing at the top and bottom
      density[y * WIDTH + x] = ramp(cover - 0.09, cover + 0.3, value) * edge;
    }
  }
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const here = density[y * WIDTH + x];
      const below = y + depth < HEIGHT ? density[(y + depth) * WIDTH + x] : 0;
      const above = y >= depth ? density[(y - depth) * WIDTH + x] : 0;
      const lit = Math.min(1, Math.max(0, here - below) * 1.05);
      const pale = Math.min(1, Math.max(0, here - above) * 0.5);
      const at = (y * WIDTH + x) * 4;
      for (let c = 0; c < 3; c++) {
        pixels[at + c] = mix(mix(BODY[c], PALE[c], pale), LIT[c], lit);
      }
      pixels[at + 3] = Math.round(here * haze * 255);
    }
  }
  const out = fileURLToPath(new URL(file, import.meta.url));
  const input = ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${WIDTH}x${HEIGHT}`, "-i", "-"];
  const encode = ["-c:v", "libwebp", "-q:v", "50", out];
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", ...input, ...encode], { input: pixels });
  if (made.status !== 0) throw new Error(String(made.stderr));
}
