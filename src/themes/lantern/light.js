import { clamp, ease, hash, mix } from "../kit/math";
import { LEFT, RIGHT, TOP } from "./matter";

/** exp(-n²) for n from 0 to 4, in 1024 steps. */
const BELL = new Float32Array(1024).map((_, i) => Math.exp(-((i / 256) ** 2)));
const bell = (n) => (n < 4 ? BELL[(n * 256) | 0] : 0);

/** The light's cross-section: a bell on a wider one, so that there is no edge anywhere. */
const VEIL = BELL.map(
  (value, i) => 0.74 * value + 0.26 * Math.exp(-((i / 256 / 1.8) ** 2)) * (1 - i / 1024),
);

/** Faint, slow unevenness of the air: a tile of 128 x 128 that repeats without a seam. */
const FOG = (() => {
  const tile = new Float32Array(128 * 128);
  for (const [cells, strength] of [
    [4, 0.6],
    [8, 0.4],
  ]) {
    const knot = (i, j) => hash((i % cells) * 31 + (j % cells) * 57 + cells * 7);
    const size = 128 / cells;
    for (let k = 0; k < tile.length; k++) {
      const x = (k & 127) / size;
      const y = (k >> 7) / size;
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [u, v] = [ease(x - i), ease(y - j)];
      const above = mix(knot(i, j), knot(i + 1, j), u);
      tile[k] += strength * mix(above, mix(knot(i, j + 1), knot(i + 1, j + 1), u), v);
    }
  }
  return tile;
})();

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

/** What one full measure of light adds to the air. */
const AIR = [62, 38, 14];
/** What an edge that catches the light gets. */
const EDGE = [84, 55, 24];
/** Night: where words lie, everything is drawn toward it. */
const NIGHT = [14, 21, 18];
const HUSH = 0.42;

/** Behind words nothing gets brighter than this (0 to 255, as a grey): 4.5:1 for every ink. */
const WORDS_MOST = 52;
/** And nothing at all brighter than this. */
const MOST = 172;

/** How far the light goes on beyond the scale, and above the lantern. */
const BEYOND = 13;
const ABOVE = 3;
/** Radius around the lantern in which its own glow is. */
const HALO = 64;

/**
 * @typedef {object} Beam the light of the lantern, one body from the knob to the fine scale
 * @property {number} fromX
 * @property {number} fromY
 * @property {number} toX
 * @property {number} toY above `fromY` for the master volume: then the light rises
 * @property {number} bend 1 goes straight; more, and it falls first and turns late
 * @property {number} strength 0 to about 1
 * @property {number} lamp 0 to 1, how much of the lantern itself can be seen
 * @property {number} spread its width, about 1
 */

/** The bar in hand and the gap below it have no words: there the lantern may be a light. */
const freeAt = (below) => ease(clamp((below + 7) / 4, 0, 1)) * ease(clamp((13 - below) / 6, 0, 1));

/** Where the middle of the light is at a height. */
export function beamAt({ fromX, fromY, toX, toY, bend }, y) {
  return mix(fromX, toX, clamp((y - fromY) / (toY - fromY || 1), 0, 1) ** bend);
}

/** The lines a beam reaches. @returns {[number, number]} */
export function beamReach({ fromY, toY }) {
  return [Math.min(fromY - HALO, toY - 40), Math.max(fromY + HALO, toY + 40)];
}

/**
 * Lets the light fall on some lines of the stage.
 *
 * @param {Uint32Array} out the finished picture
 * @param {import("./matter").Stage} stage
 * @param {Uint8Array} lines those with a mark are done
 * @param {object} light
 * @param {Beam} light.beam
 * @param {{ x: number, y: number, r: number, strength: number }[]} light.fires small lights that
 *   stand in the valley: the window, the campfire
 * @param {Float32Array} light.calm for every line, 0 to 1: how much there are words
 * @param {Float32Array} light.words for every column, 0 to 1: the same
 * @param {number} light.drift how far the air has moved, whole numbers
 * @param {number} light.columnWidth
 */
export function shade(out, stage, lines, { beam, fires, calm, words, drift, columnWidth }) {
  const { width, height, pixels, gives, edges } = stage;
  const { fromX, fromY, toY, strength, lamp, spread } = beam;
  const way = toY < fromY ? -1 : 1;
  const span = Math.max(8, Math.abs(toY - fromY));
  const widest = clamp(columnWidth * 0.27, 40, 74) * spread;

  for (let y = 0; y < height; y++) {
    if (!lines[y]) continue;
    const along = ((y - fromY) * way) / span;
    const at = clamp(along, 0, 1);
    let left = 1;
    if (along > 1) left = bell(((along - 1) * span) / BEYOND);
    else if (along < 0) left = bell((-along * span) / ABOVE);
    // Air is never quite still: the light sways a little where it is free on both ends.
    const sway = 3.5 * Math.sin(y / 29 + drift * 0.06) * Math.min(1, at * 4) * (1 - at);
    const center = beamAt(beam, y) + sway;
    const wide = 4 + 10 * Math.min(1, (at * span) / 26) + (widest - 14) * at ** 1.25;
    const body =
      strength *
      left *
      (0.42 * Math.exp((-at * span) / 30) * lamp +
        mix(lamp, 1, at ** 3) * (0.4 + 0.1 * ease(clamp(at * 2 - 1, 0, 1))));
    const below = y - fromY;
    const nearLamp = strength * lamp > 0.002 && Math.abs(below) < HALO;
    const fog = ((y + 300) & 127) << 7;
    const hush = calm[y];
    const free = nearLamp ? 0.9 * lamp * freeAt(below) : 0;
    const warm = fires.filter((fire) => Math.abs(y - fire.y) < fire.r * 3);

    for (let x = 0, i = y * width; x < width; x++, i++) {
      const color = pixels[i];
      let red = color & 255;
      let green = (color >> 8) & 255;
      let blue = (color >> 16) & 255;

      let air = 0;
      let halo = 0;
      if (body > 0.002) {
        const aside = Math.abs(x - center) / wide;
        if (aside < 4) {
          air = body * VEIL[(aside * 256) | 0] * (0.6 + 0.8 * FOG[fog + ((x + drift) & 127)]);
        }
      }
      if (nearLamp) {
        const far = Math.sqrt((x - fromX) ** 2 + below * below);
        if (far < HALO) halo = strength * lamp * (0.62 * bell(far / 7) + 0.22 * bell(far / 20));
      }
      let ground = air + halo * 0.4;
      air += halo;
      for (const fire of warm) {
        const far = Math.hypot(x - fire.x, y - fire.y) / fire.r;
        if (far >= 3) continue;
        const warmth = fire.strength * bell(far);
        ground += warmth;
        air += warmth * 0.35;
      }

      let quiet = hush * words[x];
      if (free) quiet *= 1 - free * bell(Math.abs(x - fromX) / 24);
      if (quiet > 0.01) {
        const calmer = HUSH * quiet;
        red += (NIGHT[0] - red) * calmer;
        green += (NIGHT[1] - green) * calmer;
        blue += (NIGHT[2] - blue) * calmer;
      }
      const gift = gives[i];
      if (ground > 0.004 && gift) {
        const lit = (ground * gift) / 255;
        red += red * lit * 2.7;
        green += green * lit * 2;
        blue += blue * lit * 1.2;
        const edge = edges[i];
        if (edge) {
          const facing = x < center ? edge & RIGHT : edge & LEFT;
          const caught = Math.min(1, (edge & TOP ? 0.8 : 0) + (facing ? 0.75 : 0)) * lit;
          red += EDGE[0] * caught;
          green += EDGE[1] * caught;
          blue += EDGE[2] * caught;
        }
      }
      if (air > 0.002) {
        red += AIR[0] * air;
        green += AIR[1] * air;
        blue += AIR[2] * air;
      }

      // Bright parts are pressed together below the limit, not cut off at it.
      const most = MOST - (MOST - WORDS_MOST) * Math.min(1, quiet * 1.2);
      const knee = most * 0.6;
      const bright = red * 0.3 + green * 0.59 + blue * 0.11;
      if (bright > knee) {
        const room = most - knee;
        const less = (knee + room * (1 - Math.exp((knee - bright) / room))) / bright;
        red *= less;
        green *= less;
        blue *= less;
      }
      const grain = BAYER[((y & 3) << 2) | (x & 3)];
      out[i] =
        0xff000000 |
        (Math.min(255, blue + grain) << 16) |
        (Math.min(255, green + grain) << 8) |
        Math.min(255, red + grain);
    }
  }
}
