import { Layer } from "../kit/layer";
import { backHill, frontHill } from "../kit/logo";
import { clamp, hash, mix, noise, noise2 } from "../kit/math";
import { paintPine } from "../kit/nature";

const SKY = ["#0a0f0d", "#0d1411", "#111a16", "#16211b", "#1c271f", "#262a1e", "#35291b"];
const STARS = ["#344c3e", "#5f6156", "#97947f"];
const FAR_HILL = ["#33443a", "#2c3b32", "#25322b", "#1f2a24", "#1b2520"];
const NEAR_HILL = ["#131c17", "#17221c", "#1c2820", "#212f26"];
const PATH = ["#2a241b", "#332a1f", "#3b3226"];

/** On a phone on its side: how far down the name goes, and how tall the keys are, CSS px. */
const NAME_PX = 98;
export const KEYS_PX = 198;

/**
 * Where everything in the valley stands. The hills are the two curves of the logo.
 *
 * @param {import("../scene-types").Layout} layout
 */
export function planValley({ width, height, px, shape, column, foot }) {
  const shore = foot.top + Math.round(10 / px);
  // Short phones get a smaller moon over lower hills.
  const room = clamp((height * px - 740) / 175, 0, 1);
  const side = width - column.right;
  const plan = {
    width,
    shore,
    moon: {
      x: Math.round(width * 0.6),
      y: shore - Math.round(42 + 24 * room),
      r: Math.round(11 + 4 * room),
    },
    hut: { x: Math.round(width * 0.075), y: shore - 7 },
    keeper: { x: Math.round(width * 0.47), y: shore - 22 },
    tall: 0.6 + room,
    wide: false,
    /** Words and bars fill more of a small screen, so its valley is darker: how much, 0 to 1. */
    dusk: 0.36 * clamp((330_000 - width * height * px * px) / 170_000, 0, 1),
    /** The moon stands beside the rows, not below them. */
    isBeside: shape === "side" || side > 60,
    side,
  };
  if (shape === "side") {
    // The rows take the width; what is left is the strip with the name and the keys.
    // Its place follows from those, not from the shore.
    const from = NAME_PX / px;
    const to = height - KEYS_PX / px;
    plan.moon = {
      x: Math.round(column.right + side * 0.5),
      y: Math.round((from + to) / 2),
      r: 8,
      isGone: to - from < 20,
    };
    plan.tall = 0.8;
  } else if (plan.isBeside) {
    // Beside the rows there is room for all of it.
    plan.wide = true;
    plan.tall = 1.5;
    plan.moon = { x: Math.round(width - side * 0.52), y: Math.round(shore * 0.42), r: 16 };
    plan.hut.x = Math.round(width - side * 0.5 - 20);
    plan.keeper.x = Math.round(side * 0.5);
  }
  // The sample in the picker is narrower than any phone, with its light where the moon was.
  if (width < 140) plan.moon.x = Math.round(width * 0.86);
  plan.fire = { x: plan.keeper.x + 27, y: shore - 6 };
  plan.back = (x) => Math.round(shore - 18 - (103 - backHill(x / width)) * plan.tall);
  plan.front = (x) => Math.round(shore - 14 - (103 - frontHill(x / width)) * 1.3);
  return plan;
}

/** @typedef {ReturnType<typeof planValley>} Plan */

/** Night air, nearly plain, with a breath of moonrise over the hills. @param {Plan} plan */
export function paintSky({ width, shore, moon }, words) {
  const layer = new Layer(width, shore + 2);
  const horizon = shore - 30;
  const under = Array.from({ length: width }, (_, x) => Math.exp(-(((x - moon.x) / 80) ** 2)));
  for (let y = 0; y < layer.height; y++) {
    const low = clamp(y / horizon, 0, 1.1) ** 3;
    for (let x = 0; x < width; x++) {
      const isNear = Math.abs(x - moon.x) < moon.r * 9 && Math.abs(y - moon.y) < moon.r * 7;
      const far = isNear ? Math.hypot((x - moon.x) * 0.8, y - moon.y) / (moon.r * 1.9) : 9;
      const near = isNear ? 0.6 * Math.exp(-far) : 0;
      layer.ramp(x, y, SKY, low * (3.3 + 1.7 * under[x]) + near);
    }
  }
  for (let i = 0; i < width * 0.3 + shore * 0.08; i++) {
    const x = hash(i + 9) * width;
    const y = hash(i * 3 + 5) ** 1.3 * (shore - 56);
    const bright = hash(i * 7 + 1);
    // The head scrolls, so the sky stays empty over it, all the way up.
    const hidden =
      Math.hypot(x - moon.x, y - moon.y) < moon.r + 10 ||
      words.some((box) => x > box.left - 4 && x < box.right + 4 && y < box.bottom + 5);
    if (hidden) continue;
    if (bright > 0.965) {
      layer.rect(x - 1, y, 3, 1, STARS[0]);
      layer.rect(x, y - 1, 1, 3, STARS[0]);
    }
    layer.put(x, y, STARS[bright > 0.9 ? 2 : bright > 0.55 ? 1 : 0]);
  }
  return layer;
}

/** The far hill, bare but for a few pines on its back. @param {Plan} plan */
export function paintFarHill({ width, shore, moon, back, tall }) {
  const layer = new Layer(width, shore + 2);
  for (let x = 0; x < width; x++) {
    const top = back(x);
    for (let y = Math.max(0, top); y < layer.height; y++) {
      const rough = (noise2(x / 15 + (y - top) / 9, y / 16, 9) - 0.4) * 1.5;
      layer.ramp(x, y, FAR_HILL, (y - top) / 7.5 + rough, 0.6);
    }
    layer.put(x, top, Math.abs(x - moon.x) < 46 + 30 * hash(x) ? "#5d5134" : "#3c4d41");
  }
  for (let i = 0; i < width / 26; i++) {
    const x = (0.03 + hash(i * 3.3 + 2) * 0.94) * width;
    if (tall < 1 && Math.abs(x + 4 - moon.x) < moon.r + 10) continue; // it hangs low there
    const count = 2 + Math.round(hash(i) * 3);
    for (let j = 0; j < count; j++) {
      const at = x + j * 4 - 4 + hash(i * 9 + j) * 3;
      const size = 7 + hash(i * 5 + j) * 6;
      paintPine(
        layer,
        at,
        back(at) + 3 + 7 * hash(i + 3),
        size,
        ["#18221c", "#1d2923", "#28382f"],
        {
          seed: i * 7 + j,
        },
      );
    }
  }
  return layer;
}

/** The near hill with its wood, and the cabin at the water. @param {Plan} plan */
export function paintNearHill({ width, shore, moon, front, hut, wide, side }) {
  const layer = new Layer(width, shore + 2);
  for (let x = -4; x < width + 6; x += 5) {
    // The wood opens where the two hills of the logo dip.
    const open = Math.exp(-(((x - width * 0.6) / (width * 0.11)) ** 2));
    if (hash(x * 1.7) <= open * 1.25) continue;
    const size = (12 + hash(x + 2) * 12) * (1 - open * 0.5);
    paintPine(
      layer,
      x + hash(x + 5) * 4,
      front(x) + 5 + hash(x + 7) * 3,
      size,
      ["#0f1713", "#131d18", "#1c2a22"],
      { seed: x + 200, light: x < moon.x ? 1 : -1 },
    );
  }
  [
    [-9, 38],
    [6, 47],
    [36, 50],
    [47, 40],
    [57, 34],
  ].forEach(([dx, size], i) =>
    paintPine(layer, hut.x + dx, hut.y - 4 + (i % 2) * 2, size, ["#0c130f", "#101914", "#18251d"], {
      seed: 300 + i * 13,
      light: -1,
    }),
  );
  for (let x = 0; x < width; x++) {
    const top = front(x) + 1;
    for (let y = top; y < layer.height; y++) {
      const down = (y - top) / Math.max(14, shore - top);
      const rough = noise(x / 17 + y / 5, 21) * 0.8 + noise(x / 4 - y / 3, 22) * 0.35;
      layer.ramp(x, y, NEAR_HILL, down * 1.7 + rough * 1.3);
    }
  }
  for (let i = 0; i < width * 0.34; i++) {
    const x = hash(i + 700) * width;
    const y = mix(shore - 14, shore - 1, hash(i * 5 + 3));
    if (x > hut.x - 3 && x < hut.x + 39 && y < hut.y + 3) continue;
    const color = i & 1 ? "#33493a" : "#2b3d31";
    layer.put(x, y, color);
    layer.put(x - 1, y - 1, color);
    layer.put(x + 1, y - 1 - (i & 1), color);
  }
  if (wide) {
    // Great pines hold the picture at both sides.
    const dark = ["#0a100d", "#0d1410", "#16211a"];
    [
      [3, 84, 4],
      [20, 62, 1],
      [side - 12, 46, 0],
    ].forEach(([x, size, down], i) =>
      paintPine(layer, x, shore + down, size, dark, { seed: 911 + i * 6 }),
    );
    [
      [2, 90, 4],
      [side - 10, 52, 1],
    ].forEach(([x, size, down], i) =>
      paintPine(layer, width - x, shore + down, size, dark, { seed: 941 + i * 6, light: -1 }),
    );
  }
  return layer;
}

/** Where the floor and the left wall of the cabin are on its own layer. */
export const HUT = { x: 3, y: 34 };

/** The keeper's cabin, seen from its long side: 36 wide, 27 high, its chimney and
 * the path to the water. */
export function hutLayer() {
  const layer = new Layer(42, 43);
  const { x, y } = HUT;
  for (let j = 0; j < 9; j++) {
    const along = j / 9;
    for (let i = 0; i < layer.width; i++) {
      const off = Math.abs(i - x - 18 + 9 * along * along) / (2.6 + along * 3);
      if (off < 1 - 0.35 * noise(i / 3 + j, 23)) layer.ramp(i, y + j, PATH, 2 - 1.5 * off);
    }
  }
  layer.rect(x + 5, y - 32, 5, 12, "#30332d");
  for (let j = 0; j < 9; j += 2) {
    layer.rect(x + 5 + ((j >> 1) & 1), y - 31 + j, 3, 1, "#454a3f");
  }
  layer.rect(x + 4, y - 33, 7, 1, "#4c5146");
  for (let j = 0; j < 14; j++) {
    for (let i = 1; i < 35; i++) {
      const log = j % 4;
      const plain = hash(i * 0.7 + (j >> 2) * 9) > 0.93 ? "#372a1f" : "#463626";
      layer.put(x + i, y - 1 - j, log === 3 ? "#251d16" : log === 2 ? "#5a4530" : plain);
    }
  }
  for (let j = 0; j < 14; j += 4) {
    for (const end of [x, x + 34]) {
      layer.rect(end, y - 3 - j, 2, 2, "#6b5239");
      layer.put(end, y - 2 - j, "#372a1f");
    }
  }
  for (let j = 0; j < 12; j++) {
    const slope = Math.round(j * 0.34);
    for (let i = -3 + (j < 11 ? slope : 0); i < 39 - slope; i++) {
      const seam = (i + j * 3) % 7 === 0 || j % 3 === 0;
      layer.put(
        x + i,
        y - 14 - j,
        j === 0 ? "#251d16" : seam ? "#372a1f" : j > 9 ? "#6b5239" : "#4e3b2a",
      );
    }
  }
  layer.rect(x + 1, y - 26, 34, 1, "#7d6849");
  layer.rect(x + 1, y - 13, 34, 1, "#17130f");
  layer.rect(x + 15, y - 11, 7, 11, "#17130f");
  layer.rect(x + 16, y - 10, 5, 10, "#3a2c1f");
  layer.rect(x + 18, y - 10, 1, 10, "#251d16");
  layer.rect(x + 13, y, 11, 1, "#41433a");
  for (const window of [x + 5, x + 25]) {
    layer.rect(window, y - 11, 7, 7, "#6b5239");
    layer.rect(window + 1, y - 10, 5, 5, "#1a1510");
  }
  return layer;
}

/** The panes of the two windows, from the cabin's left and its floor. */
export const WINDOWS = [6, 26];

const MOON = ["#7c4a22", "#9a642e", "#b67f3c", "#c48f49"];
const MOON_VEILED = ["#2b241c", "#33291e", "#3c3022", "#463725"];
const SEAS = [
  [-0.62, -0.1, 0.2],
  [-0.4, 0.42, 0.26],
  [0.1, 0.7, 0.2],
  [0.5, 0.62, 0.14],
];

/** The crescent of the logo: a disc of 28 with a bite of 26, set 14 to the right and 16 up. */
export function moonLayer(radius, veiled) {
  const layer = new Layer(radius * 2 + 1, radius * 2 + 1);
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const u = (x - radius) / radius;
      const v = (y - radius) / radius;
      const out = Math.hypot(u, v);
      if (out > 1.01 || Math.hypot(u - 14 / 28, v + 16 / 28) < 26 / 28) continue;
      let shade = 3.1 - 0.7 * Math.max(0, u * 0.5 + v * 0.6 + 0.1) - 0.3 * out;
      for (const [a, b, size] of SEAS) {
        const edge = size * (0.8 + 0.5 * noise(Math.atan2(v - b, u - a) * 2 + 9, a * 40));
        const inside = edge - Math.hypot((u - a) * 0.85, v - b);
        shade -= 0.8 * clamp(inside * radius * 0.35, 0, 1);
      }
      layer.ramp(x, y, veiled ? MOON_VEILED : MOON, shade, 0.22);
    }
  }
  return layer;
}
