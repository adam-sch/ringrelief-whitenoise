import { Layer } from "../kit/layer";
import { clamp, hash, mix } from "../kit/math";
import { cloudLayer, FLAME_PICTURES, flameLayer } from "../kit/nature";
import { CAT, spriteLayer } from "../kit/sprites";
import { beamAt } from "./light";
import { CLOTHES, KEEPER, LEGS, SITTING } from "./sprites";

/** Steps in a second. All that moves here moves in whole steps and whole pixels. */
export const STEPS = 8;
/** The keeper takes a pixel in so many steps. */
const STROLL = 2;
/** He sets off when the light is this far away. */
const FAR_ENOUGH = 12;

const FLAME = ["#7a4422", "#a0632f", "#bd8443"];
const WET = "#24342d";

/** @param {number} level of the sound, 0 to 1 */
export const flameHeight = (level) => Math.round(7 + level * 11);

/** One plain rectangle, as a layer. */
function block(width, height, color) {
  const layer = new Layer(width, height);
  layer.rect(0, 0, width, height, color);
  return layer;
}

const bothSides = (rows) =>
  [false, true].map((flip) => spriteLayer(rows, { flip, palette: CLOTHES }));

/**
 * Everything that moves in the valley: what lives there, and what answers to the mix.
 *
 * @param {import("./valley").Land} land
 */
export function createLife(land) {
  const { width, ground, tall, left, right, walk } = land;

  const standing = bothSides(KEEPER);
  const legs = LEGS.map(bothSides);
  const [sitting] = bothSides(SITTING);
  const cat = [false, true].map((flip) => spriteLayer(CAT, { flip }));
  const shadow = block(11, 1, "#0d1411");
  const drop = [block(1, 3, WET), block(1, 4, WET)];
  const splash = block(1, 1, WET);
  const smoke = [block(1, 1, "#2a332c"), block(2, 1, "#2a332c"), block(2, 1, "#222b25")];
  const flames = new Map();
  const pane = {
    lit: paneLayer(land.window.size, "#6f441f", "#87562a"),
    dark: paneLayer(land.window.size, "#1a1a14", "#1a1a14"),
  };
  const logs = new Layer(16, 3);
  logs.rect(2, 0, 12, 1, "#4e3b2a");
  logs.rect(0, 1, 16, 1, "#372a1f");
  logs.rect(4, 2, 9, 1, "#4e3b2a");
  const embers = new Layer(8, 1);
  embers.rect(0, 0, 8, 1, "#7a4422");
  embers.rect(3, 0, 2, 1, "#8d4f26");
  /** They belong to the moon. */
  const wisps = land.moon ? [cloudLayer(60, WISP, 8), cloudLayer(44, WISP, 5)] : [];

  /** `stride` counts his steps. */
  const keeper = { x: null, turned: 0, walks: false, stride: 0, steps: 0 };

  /** Where the light comes down on the meadow, but never in the fire. */
  function goalOf(beam, burns) {
    const light = Math.round(beamAt(beam, walk - 8));
    const aside = light - land.fire.x;
    const clear = burns && Math.abs(aside) < 15 ? land.fire.x + (aside < 0 ? -15 : 15) : light;
    return clamp(clear, left + (land.isBeside ? 8 : 20), right - 16);
  }

  /** @param {number} steps since the picture before */
  function stroll(beam, steps, still, burns) {
    const goal = goalOf(beam, burns);
    if (still || keeper.x === null) {
      Object.assign(keeper, { x: goal, turned: 0, walks: false, stride: 0, steps: 0 });
      return;
    }
    keeper.steps += steps;
    while (keeper.steps >= STROLL) {
      keeper.steps -= STROLL;
      const way = goal - keeper.x;
      keeper.walks = Math.abs(way) >= (keeper.walks ? 1 : FAR_ENOUGH);
      if (!keeper.walks) continue;
      keeper.turned = way < 0 ? 1 : 0;
      keeper.x += Math.sign(way);
      keeper.stride++;
    }
  }

  function drawKeeper(stage, seated, purrs, there) {
    // Between the two he is a little of each for a moment.
    const stands = (1 - seated) * there.keeper;
    const step = keeper.walks ? [1, 0, 2, 0][keeper.stride & 3] : 0;
    const { x, turned } = keeper;
    const top = walk - 22 + (step ? 1 : 0);
    stage.stamp(shadow, x - 5, walk, 60, stands);
    stage.stamp(legs[step][turned], x - 6, walk - 5, GIVES, stands);
    stage.stamp(standing[turned], x - 6, top, GIVES, stands);
    if (purrs) stage.stamp(cat[turned], x - 3, top - 5, GIVES, stands);

    const sits = seated * there.home;
    const { bench } = land;
    stage.stamp(sitting, bench.x + 1, bench.y - 21, GIVES, sits);
    if (purrs) stage.stamp(cat[0], bench.x + 5, bench.y - 25, GIVES, sits);
  }

  function drawFire(stage, fires, level, burns, t, share) {
    const { x, y } = land.fire;
    stage.stamp(logs, x - 8, y - 1, 200, share);
    if (!burns) {
      stage.stamp(embers, x - 4, y - 1, 0, share);
      return;
    }
    const height = flameHeight(level);
    const key = height * FLAME_PICTURES + (Math.floor(t / 3) % FLAME_PICTURES);
    if (!flames.has(key)) flames.set(key, flameLayer(height, key % FLAME_PICTURES, FLAME));
    const flame = flames.get(key);
    stage.stamp(flame, x - flame.width / 2, y - height, 0, share);
    const strength = share * (0.5 + 0.02 * Math.sin(t / 5));
    fires.push({ x, y: y - 3, r: 14 + level * 16, strength });
  }

  /** Thin rain in the open air above the meadow. It is seen where light falls through it. */
  function drawRain(stage, level, top, t, share) {
    const fall = ground - top;
    const count = Math.round(((width * fall) / 420) * (0.35 + level));
    for (let i = 0; i < count; i++) {
      const lands = ground - 26 * hash(i * 5 + 3) ** 1.5;
      const run = lands - top + 6;
      const at = hash(i * 7 + 1) * 400 + t * (2 + (i % 3) * 0.5);
      const y = top + (at % run);
      const x = hash(i * 11 + Math.floor(at / run) * 3 + 10) * (width + 20) - (y - top) * 0.08;
      if (y < lands - 4) {
        stage.stamp(drop[i & 1], x, y, 235, share);
      } else {
        stage.stamp(splash, x - 1, lands - 1, 235, share);
        stage.stamp(splash, x + 1, lands - 1, 235, share);
      }
    }
  }

  function drawMoth(stage, beam, top, t, share) {
    const low = ground - 26;
    if (low - top < 10 || beam.lamp < 0.5 || beam.toY < beam.fromY) return;
    const y = Math.round(mix(top, low, 0.42 + 0.34 * Math.sin(t / 37) + 0.1 * Math.sin(t / 9)));
    const down = (y - top) / (low - top);
    const aside = (9 + 18 * down) * Math.sin(t / 23) + 4 * Math.sin(t / 7);
    stage.stamp(MOTH[t & 1], beamAt(beam, y) + aside - 2, y - 1, 170, share);
  }

  /** A few dim glints around the foot of Play, as if it stood in the pond. */
  function drawGlints(stage, { x, y, r }, playing, t) {
    const colors = playing ? GLINTS : GLINTS_OUT;
    const sway = (i) => (playing ? Math.round(Math.sin(t / 17 + i * 1.9)) : 0);
    const edge = r - 1;
    [
      [-8, 2, 2],
      [-5, 4, 1],
      [-2, 5, 0],
    ].forEach(([up, long, color], i) => {
      const line = edge + up;
      const half = Math.round(Math.sqrt(Math.max(0, edge * edge - line * line))) + 1;
      const glint = block(long, 1, colors[color]);
      stage.stamp(glint, x - half - long + 1 - sway(i), y + line, 0);
      stage.stamp(glint, x + half + sway(i), y + line, 0);
    });
    stage.stamp(block(18, 1, colors[0]), x - 9 + sway(3), y + edge + 1, 0);
    stage.stamp(block(10, 1, colors[1]), x - 5 + sway(4), y + edge + 3, 0);
  }

  return {
    /**
     * @param {import("./matter").Stage} stage
     * @param {object} now
     * @param {number} now.t steps so far, a whole number
     * @param {number} now.steps since the picture before
     * @param {boolean} now.still
     * @param {boolean} now.playing
     * @param {number} now.seated 0 the keeper stands, 1 he sits on his bench
     * @param {import("./light").Beam} now.beam
     * @param {Record<string, number>} now.mix how loud each kind of sound is, 0 to 1
     * @param {{ home: number, keeper: number, fire: number, air: number }} now.there how much of
     *   each can be seen, 0 to 1; `air` is what flies and falls
     * @param {number} now.open the line where the rows end
     * @param {import("../scene-types").Layout} layout
     * @returns {{ x: number, y: number, r: number, strength: number }[]} small lights
     */
    draw(stage, { t, steps, still, playing, seated, beam, mix: sounds, there, open }, layout) {
      const fires = [];
      wisps.forEach((wisp, i) => {
        const { x, y, r } = land.moon;
        const sway = Math.sin(t / 900 + i * 2) * 14;
        const middle = x + [-1.1, 1.9][i] * r;
        stage.stamp(wisp, middle - wisp.width / 2 + sway, y + [5, -2][i], 0);
      });

      const { window, chimney } = land;
      stage.stamp(playing ? pane.lit : pane.dark, window.x, window.y, 0, there.home);
      if (playing && there.home > 0) {
        fires.push({ x: window.x + 3, y: window.y + 4, r: 11, strength: 0.32 * there.home });
        const wind = 1 + (sounds.wind ?? 0) * 2;
        for (let i = 0; i < 4; i++) {
          const age = (t * 0.006 + i / 4) % 1;
          if (age > 0.85) continue;
          const x = chimney.x + Math.sin(age * 5 + i) * 2 + age * 9 * wind;
          const puff = smoke[age < 0.2 ? 0 : age < 0.45 ? 1 : 2];
          stage.stamp(puff, x, chimney.y - age * 17, 60, there.home);
        }
      }
      if (sounds.fire && there.fire > 0) {
        drawFire(stage, fires, sounds.fire, playing, t, there.fire);
      }
      if (seated < 1) stroll(beam, steps, still || !there.keeper, sounds.fire > 0);
      drawKeeper(stage, seated, Boolean(sounds.purr), there);

      const top = Math.round(clamp(open - 3, ground - tall - 20, ground - 30));
      const rain = Math.max(sounds.rain ?? 0, sounds.thunder ?? 0);
      if (playing && rain) drawRain(stage, rain, top, t, there.air);
      if (playing && sounds.night)
        drawMoth(stage, beam, Math.max(top, beam.fromY + 10), t, there.air);
      drawGlints(stage, layout.play, playing, t);
      return fires;
    },
  };
}

/** How much light the keeper and his cat give back. */
const GIVES = 105;
const WISP = ["#232820", "#1b231c", "#38291b"];
const GLINTS = ["#4a3421", "#3c2c1e", "#2e251b"];
const GLINTS_OUT = ["#29231b", "#221e18", "#1c1b16"];
const MOTH = [
  ["..a..", "bbabb", "....."],
  [".a.a.", "..a..", "..a.."],
].map((rows) => spriteLayer(rows, { palette: { a: "#5b5a4c", b: "#4b5045" } }));

/** The window with its cross. */
function paneLayer(size, glass, top) {
  const layer = new Layer(size, size);
  layer.rect(0, 0, size, size, glass);
  layer.rect(0, 0, size, 2, top);
  layer.rect(2, 0, 1, size, "#3a2c1f");
  layer.rect(0, size >> 1, size, 1, "#3a2c1f");
  return layer;
}
