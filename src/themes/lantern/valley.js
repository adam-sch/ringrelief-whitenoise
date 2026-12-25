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
 * Where things are. Everything grows from the top of the foot upward, so that the meadow is
 * always right above the words there; the hills may stand behind the rows.
 *
 * @param {import("../scene-types").Layout} layout
 */
export function survey({ width, height, shape, column, rowsTop, foot, scale }) {
  const { left, right } = column;
  const ground = foot.top;
  const share = shape === "tall" ? 0.5 : 0.8;
  const tall = clamp(Math.round((ground - rowsTop) * share), 46, 108);
  const wide = shape === "wide";
  // On a phone the logo is the moon. On a large screen it is far from it: there a real one stands.
  const hasMoon = wide && width - right > 66;
  const hut = {
    x: wide ? right + 12 : left + 27,
    y: ground - clamp(Math.round(tall * 0.24 - (92 - tall) * 0.15), 5, 24),
  };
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
    hut,
    window: { x: hut.x + 22, y: hut.y - 11 },
    chimney: { x: hut.x + 26, y: hut.y - 39 },
    bench: { x: hut.x + (wide ? -15 : 38), y: hut.y + 2 },
    fire: {
      x: Math.round(mix(left, right, wide ? 0.28 : 0.44)),
      y: ground - 5 - Math.round(tall * 0.1),
    },
  };
}

/** @typedef {ReturnType<typeof survey>} Land */

/**
 * Paints everything that stands still, from back to front.
 *
 * @param {Land} land
 * @param {import("../scene-types").Layout} layout
 */
export function paintValley(land, layout) {
  const matter = new Matter(land.width, land.height);
  paintSky(matter, land, layout);
  paintHills(matter, land);
  paintMeadow(matter, land);
  paintHut(matter, land);
  paintTallPines(matter, land);
  paintPond(matter, land);
  matter.findEdges();
  return matter;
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

function paintMeadow(matter, land) {
  const { width, left, right, ground, field, shore, hut, shape } = land;
  const wide = shape === "wide";
  const door = hut.x + 16;
  const end = mix(left, right, wide ? 0.36 : 0.6);
  matter.thing(120);
  for (let x = 0; x < width; x++) {
    const top = field + 3 + 4 * noise(x / 30, 11);
    for (let y = Math.round(top); y < shore + 4; y++) {
      const down = clamp((y - top) / (ground - top), 0, 1);
      const rough = noise(x / 17 + y / 5, 21) * 0.8 + noise(x / 4 - y / 3, 22) * 0.35;
      const deep = clamp((y - ground + 8) / 26, 0, 1);
      matter.gift = Math.round(120 - 40 * deep);
      const tone = mix(down * 1.4 + rough * 1.2 + 0.7, 0.55 + 0.9 * rough, deep);
      matter.ramp(x, y, MEADOW, tone, mix(0.44, 1, deep));

      const along = (y - hut.y) / (ground + 14 - hut.y);
      if (along <= 0 || along >= 1) continue;
      const middle = mix(door, end, ease(along)) + 2 * Math.sin(y / 6);
      const aside = Math.abs(x - middle) / (2 + along * 8);
      if (aside >= 1 - 0.35 * noise(x / 3 + y, 23)) continue;
      const pale = ease(clamp((along - 0.45) / 0.5, 0, 1));
      matter.gift = 200;
      matter.ramp(x, y, PATH[Math.round(pale * 6)], 2.1 - 1.5 * aside + rough * 0.4);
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

/** A log cabin, 34 wide and 33 high, its gable to us; with pines behind it and a bench. */
function paintHut(matter, { hut: { x, y }, tall, bench, window }) {
  [
    [-7, 34, 0],
    [30, 40, 2],
    [42, 30, 0],
  ].forEach(([aside, height, lower], i) => {
    matter.thing(150);
    const size = height * (0.55 + 0.45 * Math.min(1.1, tall / 92));
    paintPine(matter, x + aside, y + lower, size, BY_THE_HUT, { seed: 300 + i * 13, light: -1 });
  });

  const middle = x + 17;
  const roof = (i) => y - 33 + Math.round(Math.abs(i - 16.5) * 1.02);
  matter.thing(185);
  matter.rect(x + 24, y - 36, 5, 14, "#262924");
  for (let j = 0; j < 14; j += 2) {
    matter.rect(x + 24 + (j % 4 ? 1 : 0), y - 36 + j, 3, 1, "#363a32");
  }
  matter.rect(x + 23, y - 37, 7, 1, "#41433a");

  matter.thing(215);
  for (let i = 2; i < 32; i++) {
    for (let at = roof(i) + 2; at < y; at++) {
      const log = (y - at) % 3;
      const knot = hash(i * 0.7 + Math.floor((y - at) / 3) * 9) > 0.9;
      matter.put(
        x + i,
        at,
        log === 1 ? "#1f1811" : log === 0 ? "#4a3a29" : knot ? "#30251a" : "#3b2e20",
      );
    }
  }
  for (let j = 0; j < 15; j += 3) {
    for (const end of [x + 1, x + 30]) {
      matter.rect(end, y - j - 3, 3, 2, "#5a4732");
      matter.put(end + 1, y - j - 3, "#3a2c1f");
    }
  }
  for (let i = 2; i < 32; i++) matter.rect(x + i, roof(i) + 2, 1, 3, "#17130f");

  matter.thing(255);
  for (let i = -4; i < 38; i++) {
    matter.put(x + i, roof(i) - 1, "#6a5539");
    matter.put(x + i, roof(i), "#4e3b2a");
    matter.put(x + i, roof(i) + 1, "#30241a");
  }
  matter.rect(middle - 1, y - 36, 2, 3, "#5a4732");

  matter.gift = 215;
  matter.rect(x + 2, y - 1, 30, 2, "#2e312b");
  matter.rect(x + 11, y - 13, 8, 13, "#17130f");
  matter.rect(x + 12, y - 12, 6, 12, "#38291c");
  matter.rect(x + 14, y - 12, 1, 12, "#251d16");
  matter.put(x + 17, y - 6, "#a3743a");
  matter.rect(x + 9, y, 12, 1, "#41433a");
  matter.rect(window.x - 1, window.y - 1, 8, 8, "#5a4732");
  matter.rect(window.x, window.y, 6, 6, "#1a1a14");
  matter.rect(x + 14, y - 22, 5, 5, "#4e3b2a");
  matter.rect(x + 15, y - 21, 3, 3, "#15140f");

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
