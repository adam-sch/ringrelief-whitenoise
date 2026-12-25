import { Layer } from "../kit/layer";
import { backHill, frontHill } from "../kit/logo";
import { clamp, hash, mix, noise } from "../kit/math";
import { paintPine } from "../kit/nature";
import { CABIN_WIDTH, houseBox, paintCabin, SHELTER_WIDTH } from "./cabin";

const SKY = [
  "#0a0f0d",
  "#0d1411",
  "#111a16",
  "#16211b",
  "#1c271f",
  "#262a1e",
  "#33291b",
  "#42301d",
];
const STARS = ["#344c3e", "#5f6156", "#97947f"];
const BACK_HILL = ["#35443a", "#2d3b32", "#25312a", "#1c2620"];
const FRONT_HILL = ["#27342c", "#212c25", "#1b251f", "#161f1a"];
/** The slopes below the logo's hills: the farthest and the nearest, from their crest down. */
const SLOPE_FAR = ["#26332b", "#1e2922", "#18221c", "#141c18"];
const SLOPE_NEAR = ["#1d2822", "#18211c", "#141c17", "#111814"];
const SLOPE_PINES = ["#101814", "#141e19", "#223029"];
const WOOD = ["#111814", "#0f1612"];
const WOOD_PINES = ["#0f1713", "#131d18", "#1d2b23"];
const HOUSE_PINES = ["#0e1612", "#121c17", "#1a2620"];
const FRONT_PINES = ["#0a100d", "#0d1410", "#16211b"];
const GROUND = ["#131c17", "#16201b", "#1a261f", "#1e2b23"];
const PATH = ["#29231b", "#322a1f", "#3a3226"];
const TUFTS = ["#26362c", "#2c3e33"];
const POND = ["#17221d", "#131c18", "#101815", "#0d1412"];

/** Chance from a list: the ground asks for it at every pixel, and `hash` would take too long. */
const CHANCE = Float32Array.from({ length: 1024 }, (_, i) => hash(i));

/** Like `noise` of the kit, but quick. */
function grain(x, seed = 0) {
  const cell = Math.floor(x);
  const at = x - cell;
  const from = CHANCE[(cell + seed * 57) & 1023];
  return from + (CHANCE[(cell + 1 + seed * 57) & 1023] - from) * at * at * (3 - 2 * at);
}

/** Between two colors "#rrggbb". */
function blend(from, to, at) {
  const part = (color, i) => parseInt(color.slice(i, i + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(mix(part(from, i), part(to, i), at))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/**
 * Where everything stands. The foot decides: the timber of the master volume lies at the
 * shore, the keeper sits on it, and the house stands behind him, a line of words higher.
 *
 * @param {import("../scene-types").Layout} layout
 */
export function plan({ width, height, px, shape, column, rowsTop, foot }) {
  const css = (length) => Math.round(length / px);
  const tall = height * px;
  // As in timber.css and in the foot: a line for the bar in hand, then the master volume. On a
  // phone the house stands above that line, or it would have to go whenever a bar opens.
  const under = foot.top + css(46) + 1;
  const ground = shape === "tall" ? foot.top - 2 : under;
  const timber = foot.top + css(tall > 820 ? 98 : tall > 500 ? 90 : 86);
  const free = width - column.right;
  const beside = shape !== "side" && free >= CABIN_WIDTH + SHELTER_WIDTH + 14;
  // On a phone on its side the number of the master volume stands at the right of the shore.
  const right = shape === "side" ? column.right - css(88) : width;
  const cabin = beside
    ? Math.round(column.right + (free - CABIN_WIDTH + SHELTER_WIDTH) / 2)
    : right - CABIN_WIDTH - (shape === "side" ? 7 : 9);
  const ridge =
    shape === "side" ? Math.round(foot.top * 0.62) : beside ? rowsTop + 62 : rowsTop + 9;
  const r = beside
    ? 21
    : shape === "side"
      ? 12
      : clamp(Math.round(Math.min(width / 13, height / 22)), 8, 16);
  const moon = {
    x: beside
      ? Math.round(column.right + free * 0.42)
      : shape === "side"
        ? Math.round(mix(column.left, column.right, 0.62))
        : width - r - 16,
    y: beside
      ? 42
      : shape === "side"
        ? Math.round(ridge - r - 8)
        : Math.max(r + 3, Math.round(rowsTop * 0.46)),
    r,
  };
  // Between the name of the master volume and its number there is always room.
  const gap = { left: column.left + css(150), right: column.right - css(88) };
  const room = gap.right - gap.left;
  return {
    ridge,
    ground,
    timber,
    shore: timber + 4,
    gap,
    seat: Math.round(gap.left + (beside ? room * 0.5 - 6 : Math.min(10, room * 0.12))),
    fire: beside
      ? { beside, x: Math.round(column.left * 0.62), y: under + 7, most: 30 }
      : {
          beside,
          x: Math.round(gap.left + room * 0.74),
          y: timber - 2,
          most: Math.min(timber - under, Math.round(room * 0.34)),
        },
    cabin,
    hasShelter: beside,
    beside,
    moon,
    light: /** @type {-1 | 1} */ (moon.x < cabin + 31 ? -1 : 1),
    swell: beside ? 2.4 : shape === "side" ? 1.1 : 1.5,
  };
}

/** @typedef {ReturnType<typeof plan>} Plan */

/**
 * The sky: a little warm around the moon.
 *
 * @param {import("../scene-types").Layout} layout
 * @param {Plan} place
 */
export function paintSky({ width }, { moon, ridge }) {
  const horizon = ridge + 6;
  const layer = new Layer(width, horizon);
  for (let y = 0; y < horizon; y++) {
    const down = (y / horizon) ** 2.6 * 4.4;
    for (let x = 0; x < width; x++) {
      const away = Math.hypot((x - moon.x) * 0.8, y - moon.y);
      layer.ramp(x, y, SKY, down + (away < 170 ? 2.2 * Math.exp(-away / 34) : 0));
    }
  }
  return layer;
}

/**
 * The stars, where there are no words.
 *
 * @param {import("../scene-types").Layout} layout
 * @param {Plan} place
 * @param {(x: number, y: number) => boolean} isWord
 */
export function paintStars({ width }, { moon, ridge, swell }, isWord) {
  const high = ridge - 14 * swell;
  const layer = new Layer(width, Math.max(1, Math.ceil(high) + 1));
  for (let i = 0; i < width * 0.32; i++) {
    const x = Math.floor(hash(i + 9) * width);
    const y = Math.floor(hash(i * 3 + 5) ** 1.1 * high);
    if (Math.hypot(x - moon.x, y - moon.y) < moon.r + 9 || isWord(x, y)) continue;
    const bright = hash(i * 7 + 1);
    layer.put(x, y, STARS[bright > 0.9 ? 2 : bright > 0.55 ? 1 : 0]);
    if (bright < 0.95) continue;
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      layer.put(x + i, y + j, STARS[0]);
    }
  }
  return layer;
}

/**
 * The land, from the logo's hills down to the pond; the sky above it stays see-through.
 *
 * @param {import("../scene-types").Layout} layout
 * @param {Plan} place
 */
export function paintLand({ width, height, shape }, place) {
  const { ridge, ground, timber, shore, cabin, beside, moon, swell } = place;
  const layer = new Layer(width, height);
  /** A line across the picture: its height at every x. */
  const line = (at) => Array.from({ length: width }, (_, x) => Math.round(at(x)));

  const wood = ground - 42;
  const back = line((x) => ridge + (backHill(x / width) - 92) * swell);
  const front = line((x) => ridge + (frontHill(x / width) - 92) * swell);

  // Long slopes between the hills and the wood, each nearer one darker.
  const from = ridge + 16 * swell;
  const count = clamp(Math.round((wood - from) / 58), 0, 4);
  const slopes = Array.from({ length: count }, (_, k) => {
    const near = count > 1 ? k / (count - 1) : 1;
    const middle = mix(from, wood, ((k + 0.55) / (count + 0.25)) ** 1.05);
    const tilt = (k % 2 ? -1 : 1) * (14 + 10 * hash(k + 3));
    return {
      near,
      crest: line(
        (x) =>
          middle +
          tilt * (x / width - 0.5) -
          12 * noise(x / 54 + k * 7, 31) -
          2.5 * noise(x / 11, 32 + k),
      ),
      colors: SLOPE_FAR.map((color, i) => blend(color, SLOPE_NEAR[i], near)),
    };
  });
  const treeline = line((x) => wood - 6 + 4 * noise(x / 21, 8));

  /** Fills from one line down to the next; what lies in front covers the rest. */
  function fill(top, bottom, colors, fall) {
    for (let x = 0; x < width; x++) {
      const end = Math.min(height, bottom[x]);
      const rough = 0.5 * noise(x / 19, 41) - 0.25;
      for (let y = Math.max(0, top[x]); y < end; y++) {
        layer.ramp(x, y, colors, ((y - top[x]) / fall) * (colors.length - 1) + rough);
      }
    }
  }
  const below = (k) => slopes[k]?.crest ?? treeline;
  const further = (lineBelow) => lineBelow.map((y) => y + 1);
  fill(back, further(front), BACK_HILL, 26 * swell);
  fill(front, further(line((x) => Math.max(front[x], below(0)[x]))), FRONT_HILL, 22 * swell);
  slopes.forEach(({ near, crest, colors }, k) => {
    const size = mix(9, 22, near);
    for (let x = -3; x < width + 4; x += near > 0.5 ? 5 : 4) {
      const chance = noise(x / 26, 60 + k);
      if (hash(x * 3 + k * 50) > 0.25 + chance * 0.8) continue;
      const at = clamp(x, 0, width - 1);
      const tree = size * (0.75 + 0.6 * hash(x + k * 31));
      paintPine(layer, x + 2 * hash(x + k), crest[at] + 4, tree, SLOPE_PINES, {
        seed: x + 40 * k + 200,
        light: x < moon.x ? 1 : -1,
        trunk: false,
      });
    }
    fill(crest, further(below(k + 1)), colors, 46);
    if (k === 0 && count > 1) paintFence(layer, crest, width);
  });

  // The wood, as a wall behind the clearing.
  const meadow = line((x) => wood + 14 + 5 * noise(x / 30, 11));
  fill(treeline, further(meadow), WOOD, 20);
  for (let x = -4; x < width + 6; x += 5) {
    const size = 24 + 17 * hash(x + 2);
    paintPine(layer, x + 4 * hash(x + 5), wood + 13 + 6 * hash(x + 7), size, WOOD_PINES, {
      seed: x + 200,
      light: x < moon.x ? 1 : -1,
    });
  }
  for (const [dx, size] of [
    [-9, 86],
    [14, 74],
    [52, 92],
    [70, 72],
    [84, 88],
    [100, 70],
    [118, 84],
  ]) {
    const x = cabin + dx;
    if (x > width + 14 || (shape === "side" && x > cabin + 80)) continue;
    paintPine(layer, x, ground - 7 + (dx % 3), size, HOUSE_PINES, { seed: 300 + dx, light: -1 });
  }

  // The clearing.
  const bank = line((x) => bankAt(x, shore));
  const deep = shore - wood - 14;
  for (let x = 0; x < width; x++) {
    for (let y = meadow[x]; y < bank[x]; y++) {
      const rough = 0.8 * grain(x / 17 + y / 5, 21) + 0.35 * grain(x / 4 - y / 3, 22);
      layer.ramp(x, y, GROUND, ((y - meadow[x]) / deep) * 1.4 + rough * 1.2);
    }
  }
  for (let i = 0; i < width * 0.34; i++) {
    const x = hash(i + 700) * width;
    const y = mix(wood + 24, shore - 5, hash(i * 5 + 3) ** 0.8);
    const color = TUFTS[i & 1];
    layer.put(x, y, color);
    layer.put(x - 1, y - 1, color);
    layer.put(x + 1, y - 1 - (i & 1), color);
  }

  // The pond.
  for (let x = 0; x < width; x++) {
    const edge = bank[x];
    for (let y = edge; y < height; y++) {
      layer.ramp(x, y, POND, (y - edge) / 26 + 0.5 * grain(x / 24, y >> 2));
    }
    layer.put(x, edge - 1, "#2b3e32");
    layer.put(x, edge, "#0d1411");
    layer.put(x, edge + 1, "#0b110f");
    if (hash(x + 31) > 0.62) layer.put(x, edge - 2, "#2b3e32");
  }
  for (let i = 0; i < (height - shore) * 0.45; i++) {
    const y = shore + 7 + Math.round(hash(i + 60) ** 1.5 * (height - shore));
    layer.rect(hash(i * 9 + 4) * width, y, 4 + Math.round(14 * hash(i * 3)), 1, "#1a2620");
  }

  const pines = beside
    ? [
        [20, timber - 2, 150],
        [52, timber - 10, 104],
        [width + 3, timber - 2, 96],
      ]
    : shape === "side"
      ? [[-2, timber - 4, 74]]
      : [
          [-3, timber - 3, Math.min(112, foot(height, timber))],
          [19, timber - 13, Math.min(64, foot(height, timber) * 0.6)],
        ];
  for (const [x, y, size] of pines) {
    paintPine(layer, x, y, size, FRONT_PINES, {
      seed: 911 + x,
      light: x < width / 2 ? 1 : -1,
      trunk: false,
    });
  }
  return layer;
}

const bankAt = (x, shore) => shore + 1.5 * Math.sin(x / 23) + 1.5 * noise(x / 6, 13);

/**
 * The house and the path from its door down to the timber, by themselves: they can go as one.
 *
 * @param {Plan} place
 */
export function paintHouse({ ground, shore, cabin, light, hasShelter }) {
  const { left, top, right } = houseBox(cabin, ground, hasShelter);
  const bottom = shore + 3;
  const layer = new Layer(right - left, bottom - top);
  const door = cabin + 31;
  for (let y = ground; y < shore + 3; y++) {
    const down = (y - ground) / Math.max(1, shore - ground);
    const middle = door - 9 * down * down;
    const half = 5 + 6 * down;
    for (let x = Math.floor(middle - half); x <= middle + half; x++) {
      const out = Math.abs(x - middle) / half;
      if (y >= Math.round(bankAt(x, shore)) || out > 1 - 0.35 * noise(x / 3 + y, 23)) continue;
      layer.ramp(x - left, y - top, PATH, 2.1 - 1.6 * out + 0.4 * noise(x / 4 + y, 22));
    }
  }
  paintCabin(layer, cabin - left, ground - top, light, hasShelter);
  return layer;
}

/** An old fence of split rails, across the first slope. */
function paintFence(layer, crest, width) {
  for (let x = Math.round(width * 0.3); x < width * 0.86; x++) {
    const y = crest[x] + 11 + Math.round(1.5 * noise(x / 9, 71));
    if (Math.abs(x / width - 0.62) < 0.03) continue;
    layer.put(x, y - 3, "#39372b");
    layer.put(x, y - 1, "#2f2e25");
    if (x % 7 === 0) layer.rect(x, y - 5, 1, 7, "#3f3c2f");
  }
}

/** On a low screen the pines in front are smaller. */
const foot = (height, timber) => (height > 300 ? 112 : timber * 0.36);
