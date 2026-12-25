import { backHill, frontHill, paintMoon } from "../kit/logo";
import { clamp, ease, hash, mix, noise, noise2 } from "../kit/math";
import { paintPine } from "../kit/nature";
import { Matter } from "./matter";

const SKY = [
  "#0c1210",
  "#0e1512",
  "#111915",
  "#151f1a",
  "#1a251e",
  "#23271d",
  "#2f281b",
  "#3b2b1b",
];
const STARS = ["#2f3d34", "#4b5347", "#7d7b68"];
const MOON = ["#6a4427", "#7a4f2a", "#8a5b2f", "#976735"];
const FAR_HILL = ["#2a372e", "#243028", "#1f2a23", "#1c2620"];
const NEAR_HILL = ["#222e27", "#1e2922", "#1a241e", "#18211c"];
const WOOD = ["#111a15", "#141f19", "#1c2922"];
const BY_THE_HUT = ["#0f1713", "#121b16", "#1a261f"];
const TALL_PINE = ["#0b110e", "#0e1612", "#16211b"];
const MEADOW = ["#121a16", "#141d18", "#18231d", "#1c2921", "#202e25"];
const TUFTS = ["#26372c", "#2c3f32"];
const POND = ["#121b17", "#0f1714", "#0d1411"];

/** The path in three tones, and how it pales into the grass in seven steps. */
const PATH = [
  ["#1f1d17", "#29241b", "#322b20"],
  ["#1d1d17", "#26251b", "#2d2c21"],
  ["#1c1e18", "#22261a", "#282c21"],
  ["#1a1e18", "#1f251a", "#232c21"],
  ["#181f18", "#1b231a", "#1e2820"],
  ["#17201a", "#18221a", "#1a251d"],
  ["#151f19", "#151f19", "#151f19"],
];

/**
 * The log cabin in two sizes. `door` is its left, width and height, `window` its left, how
 * high it is above the ground, and its size; all inside the frames.
 */
const CABINS = {
  large: { width: 34, door: [12, 6, 12], window: [22, 11, 6], attic: [14, 22, 5], pipe: [24, 5] },
  small: { width: 26, door: [8, 5, 10], window: [16, 10, 5], attic: [11, 17, 4], pipe: [18, 4] },
};
/** The chimney ends this much above the roof. */
const PIPE = 3;

/**
 * Where things are. Everything grows from the top of the foot upward, so that the meadow is
 * always right above the words there; the hills may stand behind the rows.
 *
 * @param {import("../scene-types").Layout} layout
 */
export function survey({ width, height, shape, column, rowsTop, foot, scale, px }) {
  const { left, right } = column;
  const ground = foot.top;
  const share = shape === "tall" ? 0.5 : 0.8;
  const tall = clamp(Math.round((ground - rowsTop) * share), 46, 108);
  const wide = shape === "wide";
  // On a phone the logo is the moon. On a large screen it is far from it: there a real one stands.
  const hasMoon = wide && width - right > 66;
  // The cabin stands beside the rows where there is room, else in what they leave free.
  const isBeside = wide && width - right > 62;
  const isLow = !isBeside && height * px <= 820;
  const cabin = isLow ? CABINS.small : CABINS.large;
  const hut = {
    ...cabin,
    x: isBeside ? right + 20 : left + 27,
    y: isLow ? ground - 6 : ground - clamp(Math.round(tall * 0.24 - (92 - tall) * 0.15), 5, 24),
  };
  const top = hut.y - cabin.width - PIPE;
  const bench = { x: hut.x + (isBeside ? -15 : cabin.width + 4), y: hut.y + 2 };
  return {
    width,
    height,
    shape,
    left,
    right,
    ground,
    tall,
    ridge: ground - tall,
    wood: ground - Math.round(tall * 0.6),
    field: ground - Math.round(tall * 0.4),
    /** Where the keeper walks. */
    walk: ground - 4,
    moon: hasMoon ? { x: Math.round((width + right) / 2 - 7), y: 37, r: 17 } : null,
    shore: Math.min(height, scale.bottom + 4),
    isBeside,
    hut,
    window: { x: hut.x + cabin.window[0], y: hut.y - cabin.window[1], size: cabin.window[2] },
    chimney: { x: hut.x + cabin.pipe[0] + 2, y: top - 2 },
    bench,
    /** The cabin with its chimney and its bench. */
    home: {
      left: Math.min(hut.x - 4, bench.x),
      top,
      right: Math.max(hut.x + cabin.width + 4, bench.x + 14),
      bottom: ground,
    },
    fire: {
      // Never up against the bench, however small the screen.
      x: isBeside
        ? Math.round(mix(left, right, 0.28))
        : Math.max(Math.round(mix(left, right, 0.44)), bench.x + 28),
      y: ground - 5 - Math.round(tall * 0.1),
    },
  };
}

/** @typedef {ReturnType<typeof survey>} Land */

/**
 * Paints everything that stands still, from back to front: once the valley alone, and once
 * with the cabin, its bench and the path to its door.
 *
 * @param {Land} land
 * @param {import("../scene-types").Layout} layout
 */
export function paintValley(land, layout) {
  const matter = new Matter(land.width, land.height);
  paintSky(matter, land, layout);
  paintHills(matter, land);
  paintMeadow(matter, land);
  paintNearWood(matter, land);
  const home = matter.copy();
  paintPath(home, land);
  paintHut(home, land);
  for (const one of [matter, home]) {
    paintTallPines(one, land);
    paintPond(one, land);
    one.findEdges();
  }
  return { bare: matter, home };
}

function paintSky(matter, { width, height, ridge, moon: own }, { logo, words }) {
  const moon = own ?? logo;
  matter.thing(0);
  for (let y = 0; y < height; y++) {
    const down = Math.min(1.1, y / (ridge + 16)) ** 4;
    for (let x = 0; x < width; x++) {
      const middle = 1 - Math.abs(x / width - 0.46) / 0.62;
      const far = Math.abs(x - moon.x) + Math.abs(y - moon.y);
      const near =
        far < moon.r * 12
          ? Math.exp(-Math.hypot((x - moon.x) * 0.8, y - moon.y) / (moon.r * 1.7))
          : 0;
      matter.ramp(x, y, SKY, down * (3.4 + 2.6 * middle) + 1.9 * near + 0.3);
    }
  }
  for (let i = 0; i < width * 0.34; i++) {
    const x = hash(i + 9) * width;
    const y = hash(i * 3 + 5) ** 1.3 * ridge * 0.94;
    const hidden =
      Math.hypot(x - moon.x, y - moon.y) < moon.r + 6 ||
      words.some((w) => x > w.left - 3 && x < w.right + 3 && y > w.top - 2 && y < w.bottom + 2);
    const bright = hash(i * 7 + 1);
    if (!hidden) matter.put(x, y, STARS[bright > 0.86 ? 2 : bright > 0.5 ? 1 : 0]);
  }
  if (own) paintMoon(matter, moon.x, moon.y, moon.r, MOON);
}

function paintHills(matter, { width, left, right, ground, tall, ridge, field }) {
  // The two hills of the logo, as wide as the rows; beyond them they run on level.
  const grow = Math.min((right - left) / 120, tall / 46);
  const line = (hill, x) => {
    const at = (x - left) / (right - left);
    const beyond = Math.max(0, -at, at - 1) * 120;
    // It leaves the logo's curve with the same slope, and soon runs level.
    const slope = at < 0 ? (hill(0) - hill(0.05)) / 6 : (hill(1) - hill(0.95)) / 6;
    const level = slope * 18 * (1 - Math.exp(-beyond / 18));
    const waves = 4 * Math.sin(beyond / 19) * Math.min(1, beyond / 60);
    return Math.round(ridge + (hill(at) + level + waves - 80) * grow);
  };
  for (const [hill, colors, edge, gift, seed] of [
    [backHill, FAR_HILL, "#363d2e", 38, 9],
    [frontHill, NEAR_HILL, "#28342b", 60, 10],
  ]) {
    matter.thing(gift);
    for (let x = 0; x < width; x++) {
      const top = line(hill, x);
      for (let y = top; y < ground + 4; y++) {
        const rough = (noise2(x / 15 + y / 9, y / 14, seed) - 0.4) * 1.1;
        matter.ramp(x, y, colors, (y - top) / 10 + rough);
      }
      matter.put(x, top, edge);
    }
  }
  for (let x = -4; x < width + 6; x += 6) {
    const size = (9 + hash(x + 2) * 12) * (0.6 + 0.4 * Math.min(1.1, tall / 92));
    matter.thing(95);
    paintPine(matter, x + hash(x + 5) * 4, field + 5 + hash(x + 7) * 4, size, WOOD, {
      seed: x + 200,
      light: x < width / 2 ? 1 : -1,
      trunk: false,
    });
  }
}

/** How uneven the ground is. */
const roughAt = (x, y) => noise(x / 17 + y / 5, 21) * 0.8 + noise(x / 4 - y / 3, 22) * 0.35;

function paintMeadow(matter, { width, ground, field, shore }) {
  matter.thing(120);
  for (let x = 0; x < width; x++) {
    const top = field + 3 + 4 * noise(x / 30, 11);
    for (let y = Math.round(top); y < shore + 4; y++) {
      const down = clamp((y - top) / (ground - top), 0, 1);
      const rough = roughAt(x, y);
      const deep = clamp((y - ground + 8) / 26, 0, 1);
      matter.gift = Math.round(120 - 40 * deep);
      const tone = mix(down * 1.4 + rough * 1.2 + 0.7, 0.55 + 0.9 * rough, deep);
      matter.ramp(x, y, MEADOW, tone, mix(0.44, 1, deep));
    }
  }
  for (let i = 0; i < width * 0.36; i++) {
    const x = Math.round(hash(i + 700) * width);
    const y = Math.round(mix(field + 12, ground - 1, hash(i * 5 + 3) ** 0.8));
    const color = TUFTS[i & 1];
    matter.thing(190);
    matter.put(x, y, color);
    matter.put(x - 1, y - 1, color);
    matter.put(x + 1, y - 1 - (i & 1), color);
    if (i % 3 === 0) matter.put(x + 2, y - 2, color);
  }
}

/** A few pines behind the cabin. */
function paintNearWood(matter, { hut, tall }) {
  const share = hut.width / 34;
  [
    [-7, 34, 0],
    [30, 40, 2],
    [42, 30, 0],
  ].forEach(([aside, height, lower], i) => {
    matter.thing(150);
    const size = share * height * (0.55 + 0.45 * Math.min(1.1, tall / 92));
    const x = hut.x + aside * share;
    paintPine(matter, x, hut.y + lower, size, BY_THE_HUT, { seed: 300 + i * 13, light: -1 });
  });
}

/** From the door down to the foot, where it is lost in the grass. */
function paintPath(matter, { left, right, ground, hut, isBeside }) {
  const door = hut.x + hut.door[0] + 4;
  const end = mix(left, right, isBeside ? 0.36 : 0.6);
  matter.thing(200);
  for (let y = hut.y + 1; y < ground + 14; y++) {
    const along = (y - hut.y) / (ground + 14 - hut.y);
    const middle = mix(door, end, ease(along)) + 2 * Math.sin(y / 6);
    const half = 2 + along * 8;
    const pale = ease(clamp((along - 0.45) / 0.5, 0, 1));
    if (pale > 0.95) continue;
    for (let x = Math.ceil(middle - half); x <= middle + half; x++) {
      const aside = Math.abs(x - middle) / half;
      if (aside >= 1 - 0.35 * noise(x / 3 + y, 23)) continue;
      const tone = 2.1 - 1.5 * aside + roughAt(x, y) * 0.4;
      matter.ramp(x, y, PATH[Math.round(pale * 6)], tone);
    }
  }
}

/** A log cabin, its gable to us, and a bench. */
function paintHut(matter, { hut, bench }) {
  const { x, y, width, door, window, attic, pipe } = hut;
  const half = (width - 1) / 2;
  const roof = (i) => y - width + 1 + Math.round(Math.abs(i - half) * 1.02);
  const top = y - width - PIPE + 1;
  matter.thing(185);
  matter.rect(x + pipe[0], top, pipe[1], 14, "#262924");
  for (let j = 0; j < 14; j += 2) {
    matter.rect(x + pipe[0] + (j % 4 ? 1 : 0), top + j, pipe[1] - 2, 1, "#363a32");
  }
  matter.rect(x + pipe[0] - 1, top - 1, pipe[1] + 2, 1, "#41433a");

  matter.thing(215);
  for (let i = 2; i < width - 2; i++) {
    for (let at = roof(i) + 2; at < y; at++) {
      const log = (y - at) % 3;
      const knot = hash(i * 0.7 + Math.floor((y - at) / 3) * 9) > 0.9;
      const bark = knot ? "#30251a" : "#3b2e20";
      matter.put(x + i, at, log === 1 ? "#1f1811" : log === 0 ? "#4a3a29" : bark);
    }
  }
  for (let j = 0; j < width * 0.42; j += 3) {
    for (const end of [x + 1, x + width - 4]) {
      matter.rect(end, y - j - 3, 3, 2, "#5a4732");
      matter.put(end + 1, y - j - 3, "#3a2c1f");
    }
  }
  for (let i = 2; i < width - 2; i++) matter.rect(x + i, roof(i) + 2, 1, 3, "#17130f");

  matter.thing(255);
  for (let i = -4; i < width + 4; i++) {
    matter.put(x + i, roof(i) - 1, "#6a5539");
    matter.put(x + i, roof(i), "#4e3b2a");
    matter.put(x + i, roof(i) + 1, "#30241a");
  }
  matter.rect(x + half - 0.5, top, 2, 3, "#5a4732");

  matter.gift = 215;
  matter.rect(x + 2, y - 1, width - 4, 2, "#2e312b");
  const [doorX, doorWide, doorTall] = [x + door[0], door[1], door[2]];
  matter.rect(doorX - 1, y - doorTall - 1, doorWide + 2, doorTall + 1, "#17130f");
  matter.rect(doorX, y - doorTall, doorWide, doorTall, "#38291c");
  matter.rect(doorX + 2, y - doorTall, 1, doorTall, "#251d16");
  matter.put(doorX + doorWide - 1, y - doorTall / 2, "#a3743a");
  matter.rect(doorX - 3, y, doorWide + 6, 1, "#41433a");
  const frame = window[2] + 2;
  matter.rect(x + window[0] - 1, y - window[1] - 1, frame, frame, "#5a4732");
  matter.rect(x + attic[0], y - attic[1], attic[2], attic[2], "#4e3b2a");
  matter.rect(x + attic[0] + 1, y - attic[1] + 1, attic[2] - 2, attic[2] - 2, "#15140f");

  matter.thing(215);
  matter.rect(bench.x - 1, bench.y - 7, 14, 2, "#5a4732");
  matter.rect(bench.x - 1, bench.y - 5, 14, 1, "#30241a");
  matter.rect(bench.x, bench.y - 4, 2, 4, "#3a2c1f");
  matter.rect(bench.x + 10, bench.y - 4, 2, 4, "#3a2c1f");
}

/** The tall pines that frame the valley, nearest to us. */
function paintTallPines(matter, { shape, width, left, right, ground, tall, shore }) {
  const pine = (x, base, height, seed, light) => {
    matter.thing(210);
    paintPine(matter, x, base, height, TALL_PINE, { seed, light });
  };
  if (shape === "wide") {
    pine(left - 34, ground + 4, 118, 911, 1);
    pine(left - 70, ground + 14, 140, 917, 1);
    pine(left - 104, ground + 2, 96, 929, 1);
    pine(right + 78, ground + 8, 116, 921, -1);
    pine(right + 112, ground + 16, 134, 925, -1);
    if (left > 130) pine(left - 132, ground + 12, 122, 933, 1);
    if (width - right > 150) pine(right + 146, ground + 4, 100, 937, -1);
  } else if (shape === "side") {
    pine(width - 5, shore - 1, 62, 917, -1);
  } else {
    pine(left + 4, ground + 2, tall * 0.98, 911, 1);
    pine(right - 5, ground + 1, tall * 0.86, 921, -1);
    pine(right - 26, ground - 6, tall * 0.5, 925, -1);
  }
}

function paintPond(matter, { shape, width, height, left, right, shore }) {
  const bank = (x) => Math.round(shore + 2 * Math.sin(x / 23) + 1.5 * noise(x / 6, 13));
  matter.thing(26);
  for (let x = 0; x < width; x++) {
    const top = bank(x);
    for (let y = top; y < height; y++) {
      matter.ramp(x, y, POND, (y - top) / 22 + 0.4 * noise(x / 24, y >> 2));
    }
    matter.put(x, top - 1, "#26372c");
    matter.put(x, top, "#0a0f0d");
    if (hash(x + 31) > 0.6) matter.put(x, top - 2, "#26372c");
  }
  matter.thing(200);
  for (let x = 0; x < width; x++) {
    if (hash(x * 3 + 8) <= 0.93) continue;
    matter.rect(x, bank(x) - 1, 4, 2, "#2c332c");
    matter.rect(x + 1, bank(x) - 2, 2, 1, "#3a4239");
  }
  const reeds =
    shape === "wide"
      ? [left - 26, right + 20, 30, width - 60]
      : [2, shape === "side" ? right + 8 : width - 13];
  for (const start of reeds) {
    for (let i = 0; i < 5; i++) {
      const x = Math.round(start + i * 2.4);
      const tall = 4 + Math.round(hash(x * 3) * 6);
      const base = bank(clamp(x, 0, width - 1)) + 2;
      matter.thing(200);
      for (let j = 0; j < tall; j++) matter.put(x + (j > tall * 0.6 ? 1 : 0), base - j, "#24342a");
      if (i % 3 === 1) matter.rect(x + 1, base - tall - 2, 1, 3, "#3a2c1f");
    }
  }
}
