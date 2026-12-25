import { clamp, ease, hash, mix } from "../kit/math";
import { LEFT, RIGHT, TOP } from "./matter";

/** exp(-n) for n from 0 to 9, in 1152 steps: this is looked up for every pixel. */
const FALL = new Float32Array(1153).map((_, i) => Math.exp(-i / 128));
const fall = (n) => (n < 9 ? FALL[(n * 128) | 0] : 0);

/** A bell, 1 in the middle and nothing from 3 on. @param {number} square of the distance */
const bell = fall;

/** Where the light's cross-section ends. */
const SIDES = 3;
/** That cross-section: a bell on a wider one, so that there is no edge anywhere. */
const VEIL = new Float32Array(768).map((_, i) => {
  const n = i / 256;
  return 0.74 * Math.exp(-(n ** 2)) + 0.26 * Math.exp(-((n / 1.6) ** 2)) * (1 - n / SIDES);
});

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
 * @param {number} light.px CSS pixels per art pixel
 */
export function shade(out, stage, lines, { beam, fires, calm, words, drift, columnWidth, px }) {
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
    if (along > 1) left = bell((((along - 1) * span) / BEYOND) ** 2);
    else if (along < 0) left = bell(((along * span) / ABOVE) ** 2);
    // Air is never quite still: the light sways a little where it is free on both ends.
    const sway = 3.5 * Math.sin(y / 29 + drift * 0.06) * Math.min(1, at * 4) * (1 - at);
    const center = beamAt(beam, y) + sway;
    const wide = 4 + 10 * Math.min(1, (at * span) / 26) + (widest - 14) * at ** 1.25;
    const body =
      strength *
      left *
      (0.42 * Math.exp((-at * span) / 30) * lamp +
        mix(lamp, 1, at ** 3) * (0.4 + 0.1 * ease(clamp(at * 2 - 1, 0, 1))));
    const beamFrom = body > 0.002 ? center - wide * SIDES : Infinity;
    const beamTo = center + wide * SIDES;
    const below = y - fromY;
    const glow = strength * lamp;
    const haloFrom = glow > 0.002 && Math.abs(below) < HALO ? fromX - HALO : Infinity;
    const haloTo = fromX + HALO;
    const free = haloFrom < Infinity ? freeAt((below * px) / 2) : 0;
    const warm = fires.filter((fire) => Math.abs(y - fire.y) < fire.r * 3);
    const fog = ((y + 300) & 127) << 7;
    const hush = calm[y];

    for (let x = 0, i = y * width; x < width; x++, i++) {
      const color = pixels[i];
      let red = color & 255;
      let green = (color >> 8) & 255;
      let blue = (color >> 16) & 255;

      const quiet = hush * words[x];
      if (quiet > 0.01) {
        const calmer = HUSH * quiet;
        red += (NIGHT[0] - red) * calmer;
        green += (NIGHT[1] - green) * calmer;
        blue += (NIGHT[2] - blue) * calmer;
      }

      let air = 0;
      let halo = 0;
      if (x > beamFrom && x < beamTo) {
        const aside = (Math.abs(x - center) / wide) * 256;
        air = body * VEIL[aside | 0] * (0.6 + 0.8 * FOG[fog + ((x + drift) & 127)]);
      }
      if (x > haloFrom && x < haloTo) {
        const far = (x - fromX) * (x - fromX) + below * below;
        halo = glow * (0.62 * bell(far / 49) + 0.22 * bell(far / 400));
      }
      let ground = air + halo * 0.4;
      const above = halo * free * quiet;
      air += halo - above;
      for (let k = 0; k < warm.length; k++) {
        const fire = warm[k];
        const right = x - fire.x;
        const down = y - fire.y;
        const far = (right * right + down * down) / (fire.r * fire.r);
        const warmth = fire.strength * bell(far);
        ground += warmth;
        air += warmth * 0.35;
      }

      if (ground > 0.004) {
        const gift = gives[i];
        if (gift) {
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
        const less = (knee + room * (1 - fall((bright - knee) / room))) / bright;
        red *= less;
        green *= less;
        blue *= less;
      }
      // The limit is for words. At the lantern there are none, and its glow comes on top.
      if (above > 0.002) {
        red += AIR[0] * above;
        green += AIR[1] * above;
        blue += AIR[2] * above;
      }
      const grain = BAYER[((y & 3) << 2) | (x & 3)];
      red += grain;
      green += grain;
      blue += grain;
      out[i] =
        0xff000000 |
        ((blue < 255 ? blue : 255) << 16) |
        ((green < 255 ? green : 255) << 8) |
        (red < 255 ? red : 255);
    }
  }
}
