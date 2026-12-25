import { approach, clamp, hash, mix } from "../kit/math";
import { cloudLayer, FLAME_PICTURES, flameLayer, glowLayer } from "../kit/nature";
import { CAT, KEEPER_SITTING, LANTERN, PALETTE, spriteLayer } from "../kit/sprites";
import {
  bandLayer,
  bankAt,
  drawBarOnWater,
  drawLight,
  drawRing,
  drawTail,
  paintPond,
  rimLayer,
  RING_S,
  touchesWords,
  waterBand,
} from "./pond";
import {
  HUT,
  hutLayer,
  KEYS_PX,
  moonLayer,
  paintFarHill,
  paintNearHill,
  paintSky,
  planValley,
  WINDOWS,
} from "./valley";
import { drawRain, mistLayer, rainCloudLayer } from "./weather";

/** Pictures a second while it plays; everything that sways counts in these. */
const TICKS = 8;
/** The scale on the water is as tall as the controls draw it, CSS px. */
const BAND_PX = 26;
/** Below the last row there is a gap and some air, CSS px. */
const BELOW_ROWS_PX = 34;
/** What the picture answers to, by category of sound. */
const WEATHER = {
  noise: ["noise"],
  rain: ["rain", "thunder"],
  fire: ["fire"],
  water: ["ocean", "stream", "waterfall", "shower", "underwater"],
};
/** How bright the lamps are while nobody touches the phone. */
const RESTING_LAMP = 0.8;
/** A value on the move sends out a ring at most this often, s. */
const RING_EVERY_S = 0.85;
const NIGHT = "#0a0f0d";
/** The sprites, with nothing brighter than the words. */
const DIM = { ...PALETTE, z: "#b5ae99", f: "#d6a65a" };
/** Behind words on the water nothing is brighter than this: from the edge to the words. */
const CALM = ["#3a3327", "#2b2f23", "#20291f", "#18221c"];
const CALM_LAND = "#2b3a30";
/** The words of the master volume and the keys from their edges, and the keys together, CSS px. */
const MASTER_NAME_PX = 150;
const MASTER_VALUE_PX = 84;
const KEYS_WIDE_PX = 480;
/** From the top of the foot to the scale, on a low screen, CSS px. */
const DIAL_PX = 48;

/** A color on its way to another, both "#rrggbb". */
function blend(from, to, share) {
  const parts = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const goal = parts(to);
  return (
    "#" +
    parts(from)
      .map((part, i) =>
        Math.round(mix(part, goal[i], share))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** Where words always stand at the foot, below the scale. @param {import("../scene-types").Layout} at */
function wordsOnWater({ width, height, px, shape, column, play, scale }, bandBottom) {
  const { left, right } = column;
  const isSide = shape === "side";
  const keysTop = isSide ? height - KEYS_PX / px : play.y - play.r - 2;
  const keys = isSide
    ? { left: right, right: width }
    : { left: play.x - KEYS_WIDE_PX / px / 2, right: play.x + KEYS_WIDE_PX / px / 2 };
  const master = { top: scale.bottom, bottom: isSide ? height : keysTop };
  return [
    { left, right, top: bandBottom, bottom: scale.bottom },
    { ...master, left, right: left + MASTER_NAME_PX / px },
    { ...master, left: right - MASTER_VALUE_PX / px, right },
    { ...keys, top: keysTop, bottom: height },
  ];
}

/**
 * The night keeper's valley, and his pond with the fine scale on it. The knob in hand is a
 * small lantern: its light lies on the water straight below it and ends in the needle.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  /** @type {Map<string, CanvasImageSource>} */
  const images = new Map();
  /** @param {string} name @param {() => import("../kit/layer").Layer} paint */
  function keep(name, paint) {
    if (!images.has(name)) images.set(name, kit.bake(paint()));
    return images.get(name);
  }
  const glowOf = (radius, flat = 1) =>
    keep(`glow ${radius} ${flat}`, () => glowLayer(radius, { flat }));

  let layout;
  let plan;
  let sky;
  let farHill;
  let nearHill;
  let pond;
  let band;
  /** Boxes at the foot where no ripple may strike through a word. */
  let footWords;

  /** 1 while it plays, 0 when paused: windows, lantern, fire and moonlight on the key. */
  let lamp = 0;
  /** How much is there of what stands or hangs in the valley: all of it, or none. */
  const there = { moon: 0, cloud: 0, hut: 0, keeper: 0, fire: 0 };
  /** The ground of the scale, which goes when nothing is in hand. */
  let ground = 0;
  /** How far the moon is behind its cloud. */
  let veil = 0;
  const weather = { noise: 0, rain: 0, fire: 0, water: 0 };
  /** The light on the water, and the one before it, which goes out where it was. */
  let light = { key: "", x: 0, strength: 0 };
  /** With nothing in hand the light on the water is the moon's. */
  let moonlight = 0;
  let ghost = { x: 0, strength: 0 };
  let rings = [];
  let sinceRing = RING_EVERY_S;
  let ringX = 0;
  let sinceTaken = 60;

  function paint(next) {
    const before = layout;
    if (next.scale.top < next.foot.top) {
      // A sheet that needs the room has put the scale away. The shore stays behind it.
      const isSame = before?.width === next.width && before.height === next.height;
      const top = isSame ? before.foot.top : next.scale.top - Math.round(DIAL_PX / next.px);
      next.foot = { top: Math.min(next.foot.top, top) };
    }
    layout = next;
    plan = planValley(next);
    const { width, height, scale, px } = next;
    const far = paintFarHill(plan);
    const near = paintNearHill(plan);
    sky = kit.bake(paintSky(plan, next.words));
    farHill = kit.bake(far);
    nearHill = kit.bake(near);
    band = {
      top: scale.top - 2,
      bottom: scale.top + Math.round(BAND_PX / px) + 2,
    };
    band.height = band.bottom - band.top;
    footWords = wordsOnWater(next, band.bottom);
    pond = kit.bake(paintPond(plan, height, far, near, footWords));
    band.water = kit.bake(waterBand(width, band.height));
    band.fills = new Map();
    rings = [];
  }

  /** The filled part of the scale, in the dye of the sound in hand. */
  function fillOf(dye) {
    if (!band.fills.has(dye)) {
      const color = blend(dye, NIGHT, 0.25);
      band.fills.set(
        dye,
        kit.bake(bandLayer(layout.width, band.height, color, blend(dye, NIGHT, 0.4))),
      );
    }
    return band.fills.get(dye);
  }

  function dyeOf({ key }, sounds) {
    const sound = sounds.find(({ id }) => key === id || key.startsWith(`${id}:`));
    return sound ? kit.colors.dyes[sound.category] : kit.colors.bar;
  }

  /** @param {CanvasRenderingContext2D} g */
  function glow(g, image, x, y, strength) {
    if (strength <= 0.01) return;
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = Math.min(1, strength);
    g.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height / 2));
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  /**
   * Things are either there or not: before the rows or a sheet reach one, all of it goes.
   *
   * @param {number} rowsEnd
   * @param {boolean} covered
   * @param {(value: number, goal: number, pace?: number) => number} ease
   */
  function clear(rowsEnd, covered, ease) {
    const { moon, hut, keeper, fire, wide, isBeside } = plan;
    const isFree = (top) => !covered && top > rowsEnd;
    const goals = {
      moon: !moon.isGone && (isBeside || isFree(moon.y - moon.r - 1)),
      cloud: wide || isFree(rainCloudY() - 13),
      hut: wide || isFree(hut.y - 34),
      keeper: wide || isFree(keeper.y),
      fire: wide || isFree(fire.y - 18),
    };
    for (const name in there) there[name] = ease(there[name], goals[name] ? 1 : 0, 0.16);
  }

  const rainCloudY = () => plan.moon.y - 2 - 9 * Math.max(0, 1.6 - plan.tall);

  function drawSky(g, ticks) {
    const { moon } = plan;
    g.drawImage(sky, 0, 0);
    const image = (veiled) => keep(`moon ${moon.r} ${veiled}`, () => moonLayer(moon.r, veiled));
    const free = there.moon;
    glow(
      g,
      glowOf(moon.r + 15),
      moon.x - moon.r * 0.25,
      moon.y + moon.r * 0.2,
      free * (1 - 0.75 * veil) * (0.45 + 0.2 * lamp),
    );
    for (const [veiled, strength] of [
      [true, free],
      [false, free * (1 - veil)],
    ]) {
      if (strength < 0.02) continue;
      g.globalAlpha = strength;
      g.drawImage(image(veiled), moon.x - moon.r, moon.y - moon.r);
    }
    g.globalAlpha = 1;
    // Thin clouds that sway, and never drift behind a word.
    const clouds = [
      [-74, -0.5, 50, 5, 9, 1],
      [-20, moon.r < 13 ? 1.15 : 0.55, 64, 8, 14, 1],
      [-30, -0.05, 58, 21, 6, veil],
      [-22, -0.75, 40, 27, 5, veil],
    ];
    for (const [dx, dy, wide, seed, sway, strength] of clouds) {
      if (strength * free < 0.02 || (plan.moon.r < 11 && dx === -74)) continue;
      const cloud = keep(`cloud ${wide}`, () =>
        cloudLayer(wide, ["#2e3327", "#232c23", "#4a3420"], seed),
      );
      g.globalAlpha = strength * free;
      const x = moon.x + dx + Math.sin(ticks / 420 + seed) * sway;
      g.drawImage(cloud, Math.round(x), Math.round(moon.y + dy * moon.r - 4));
    }
    g.globalAlpha = 1;
  }

  function drawMist(g, ticks) {
    const { width, shore, tall } = plan;
    const count = 2 + Math.round(weather.noise * 2);
    g.globalAlpha = Math.min(1, weather.noise * 4);
    for (let i = 0; i < count; i++) {
      const long = Math.round(Math.min(width, 260) * (0.5 + 0.28 * hash(i + 4)));
      const high = Math.max(2, Math.round(4 + weather.noise * 5 - i));
      const bank = keep(`mist ${long} ${high}`, () => mistLayer(long, high));
      g.drawImage(
        bank,
        Math.round(
          width * [0.3, 0.74, 0.1, 0.94][i] - long / 2 + Math.sin(ticks / 150 + i * 2.2) * 9,
        ),
        Math.round(shore - 12 - 11 * tall - i * 4 * Math.min(1, tall) - bank.height / 2),
      );
    }
    g.globalAlpha = 1;
  }

  function drawWeather(g, { ticks, isHidden }) {
    const { moon, width, wide } = plan;
    if (weather.rain > 0.02) {
      const cloud = {
        x: (wide ? moon.x - 70 : width * 0.2) + Math.sin(ticks / 90) * 2,
        y: rainCloudY(),
        width: 72 + 2 * Math.round(weather.rain * 10),
      };
      const shown = Math.min(1, weather.rain * 4);
      if (lamp > 0.05) {
        g.globalAlpha = lamp * shown;
        drawRain(g, plan, weather.rain, cloud, ticks, isHidden);
      }
      g.globalAlpha = shown * there.cloud;
      const image = keep(`rain ${cloud.width}`, () => rainCloudLayer(cloud.width));
      g.drawImage(image, Math.round(cloud.x - cloud.width / 2), Math.round(cloud.y - 14));
      g.globalAlpha = 1;
    }
    const burning = Math.min(1, weather.fire * 4) * there.fire;
    if (burning > 0.02) drawFire(g, ticks, burning);
  }

  function drawFire(g, ticks, burning) {
    const { x, y } = plan.fire;
    const height = Math.round(9 + weather.fire * 8);
    const reach = 2 * Math.round((15 + weather.fire * 14) / 2);
    glow(g, glowOf(reach, 0.6), x, y - 3, (0.2 + 0.65 * lamp) * burning);
    g.globalAlpha = burning;
    const rect = (dx, dy, width, height, color) => {
      g.fillStyle = color;
      g.fillRect(x + dx, y + dy, width, height);
    };
    rect(-6, 0, 4, 2, "#343830");
    rect(3, 0, 4, 2, "#343830");
    rect(-1, 1, 4, 1, "#4c493d");
    rect(-5, -1, 10, 1, "#4e3b2a");
    rect(-3, -2, 7, 1, "#6b5239");
    rect(-3, -1, 2, 1, "#7a4422");
    rect(0, -1, 2, 1, "#b0662f");
    g.globalAlpha = lamp * burning;
    const picture = Math.floor(ticks / 4) % FLAME_PICTURES;
    const flame = keep(`flame ${height} ${picture}`, () =>
      flameLayer(height, picture, ["#7a4422", "#b0662f", "#d08d43"]),
    );
    g.drawImage(flame, Math.round(x - flame.width / 2), y - height - 1);
    g.globalAlpha = 1;
  }

  /** The keeper has done his rounds: he sits at the water, the cat on his cap. */
  function drawKeeper(g, ticks) {
    const { keeper } = plan;
    drawHut(g, ticks, there.hut);
    const free = there.keeper;
    if (free < 0.02) return;
    const { x, y } = keeper;
    const breath = lamp > 0.5 && ticks % 44 < 7 ? 1 : 0;
    const asleep = 1 - Math.min(1, lamp / RESTING_LAMP);
    g.globalAlpha = free;
    g.fillStyle = "#372a1f";
    g.fillRect(x - 1, y + 13, 13, 5);
    g.fillStyle = "#6b5239";
    g.fillRect(x - 1, y + 12, 13, 2);
    g.drawImage(
      keep("keeper", () => spriteLayer(KEEPER_SITTING, { palette: DIM })),
      x,
      y + breath,
    );
    g.drawImage(
      keep("cat", () => spriteLayer(CAT, { palette: DIM })),
      x + 3,
      y + 1 + breath,
    );
    glow(g, glowOf(13), x - 5, y + 15, 0.9 * lamp * free);
    g.globalAlpha = free;
    g.drawImage(
      keep("lantern", () => spriteLayer(LANTERN, { palette: DIM })),
      x - 7,
      y + 13,
    );
    if (asleep > 0.02) {
      g.globalAlpha = asleep * free;
      g.fillStyle = "#4a2c18";
      g.fillRect(x - 7, y + 15, 3, 2);
      g.fillStyle = "#5f6156";
      for (const [dx, dy] of [
        [14, -2],
        [19, -8],
      ]) {
        g.fillRect(x + dx, y + dy, 3, 1);
        g.fillRect(x + dx + 1, y + dy + 1, 1, 1);
        g.fillRect(x + dx, y + dy + 2, 3, 1);
      }
    }
    g.globalAlpha = 1;
  }

  function drawHut(g, ticks, free) {
    if (free < 0.02) return;
    const { hut } = plan;
    g.globalAlpha = free;
    g.drawImage(keep("hut", hutLayer), hut.x - HUT.x, hut.y - HUT.y);
    for (const window of WINDOWS) {
      const x = hut.x + window;
      const y = hut.y - 10;
      g.globalAlpha = lamp * free;
      g.fillStyle = "#8a5729";
      g.fillRect(x, y, 5, 5);
      g.globalAlpha = free;
      g.fillStyle = "#4e3b2a";
      g.fillRect(x + 2, y, 1, 5);
      g.fillRect(x, y + 2, 5, 1);
      glow(g, glowOf(11), x + 2, y + 2, 0.7 * lamp * free);
    }
    if (lamp > 0.05) {
      g.globalAlpha = lamp * free;
      for (let i = 0; i < 5; i++) {
        const up = (ticks * 0.006 + i / 5) % 1;
        g.fillStyle = up < 0.6 ? "#2c352e" : "#222b25";
        const x = hut.x + 7 + Math.sin(up * 5 + i) * 2.5 + up * 7;
        g.fillRect(
          Math.round(x),
          Math.round(hut.y - 35 - up * 20),
          up < 0.3 ? 2 : 3,
          up < 0.3 ? 1 : 2,
        );
      }
      g.globalAlpha = 1;
    }
  }

  /** The rows stand in dark air: nothing of the valley shows in the gaps between them. */
  function darkenRows(g, rows, rowsEnd) {
    if (!rows) return;
    const { left, right } = layout.column;
    const top = Math.round(rows.top);
    const bottom = Math.round(rowsEnd);
    g.fillStyle = NIGHT;
    g.globalAlpha = 0.72;
    if (bottom > top) g.fillRect(left, top, right - left, bottom - top);
    for (let i = 0; i < 5; i++) {
      g.globalAlpha = 0.6 - i * 0.12;
      g.fillRect(left, Math.max(top, bottom) + i, right - left, 1);
    }
    g.globalAlpha = 1;
  }

  function drawScale(g, held, dye) {
    const needle = held?.needle;
    const { width } = layout;
    const part = (image, from, to) => {
      const left = clamp(Math.round(from), 0, width);
      const right = clamp(Math.round(to), 0, width);
      if (right <= left) return;
      const size = [right - left, band.height];
      g.drawImage(image, left, 0, ...size, left, band.top, ...size);
    };
    g.globalAlpha = ground;
    if (!needle) {
      if (ground > 0.02) part(band.water, layout.column.left, layout.column.right);
      g.globalAlpha = 1;
      return;
    }
    part(band.water, needle.from, needle.to);
    if (held.on) part(fillOf(dye), needle.fillFrom, needle.fillTo);
    g.globalAlpha = 1;
  }

  /** Lets go of the light of what was in hand before, and lights the new one. */
  function follow({ held, playing, resting, covered, still, step, dragging }, rowsEnd) {
    const ease = (value, goal, pace = 0.2) => (still ? goal : approach(value, goal, step, pace));
    clear(rowsEnd, covered, ease);
    ground = ease(ground, held ? 1 : 0);
    lamp = ease(lamp, playing ? (resting ? RESTING_LAMP : 1) : 0);
    const key = held?.on && held.needle ? held.key : "";
    if (key !== light.key) {
      if (light.strength > ghost.strength) ghost = { x: light.x, strength: light.strength };
      light = { key, x: held?.needle?.x ?? light.x, strength: 0 };
      sinceTaken = 0;
    }
    ghost.strength = ease(ghost.strength, 0, 0.12);
    if (key) {
      light.x = held.needle.x;
      // The scale stays when its knob is scrolled away, and so does a trace of its light.
      const power = (playing ? 1 : 0.85) * (resting ? 0.75 : 1);
      light.strength = ease(light.strength, power * Math.max(0.5, held.seen), 0.12);
    }
    const isMoons = !key && !covered && held?.place !== "master" && !plan.isBeside;
    moonlight = ease(moonlight, isMoons ? 0.8 : 0);
    const near = key && held.place !== "master" ? Math.abs(light.x - plan.moon.x) : Infinity;
    veil = ease(veil, clamp((plan.moon.r + 16 - near) / 16, 0, 1), 0.25);

    // Rings: one where the light comes down, and few and faint ones while a value moves.
    const lands = held?.place === "row" ? fallOf(held) : 0;
    const landed = key && sinceTaken <= lands && sinceTaken + step > lands;
    sinceTaken = still ? 60 : sinceTaken + step;
    sinceRing += step;
    rings = still ? [] : rings.filter((ring) => (ring.age += step) < RING_S);
    const moved = dragging && key && Math.abs(light.x - ringX) > 2 && sinceRing > RING_EVERY_S;
    if (!still && (landed || moved)) {
      rings.push({ x: light.x, y: band.top - 2, age: 0, warm: landed, seed: rings.length * 7 });
      if (rings.length > 3) rings.shift();
      sinceRing = 0;
      ringX = light.x;
    }
  }

  /** How long the drop falls from the knob to the water, s. */
  const fallOf = ({ knob }) => clamp(0.16 + (plan.shore - knob.y) * 0.0012, 0.16, 0.42);

  function drawHand(g, { held, playing, still, ticks, sounds, quiet }) {
    const { shore } = plan;
    if (!held || held.needle) drawScale(g, held, held && dyeOf(held, sounds));

    // Rings stay on the water around the scale: none reaches the words below.
    g.save();
    g.beginPath();
    g.rect(0, shore, layout.width, band.bottom - shore);
    g.clip();
    g.globalCompositeOperation = "lighter";
    for (const ring of rings) {
      // Paused, the pictures end soon after the hand does, and so must the rings.
      drawRing(g, ring, playing ? 1 : clamp(1 - ring.age / 0.7, 0, 1));
    }
    g.restore();

    const drawWay = (x, strength, options) => {
      if (strength < 0.02) return;
      const top = bankAt(shore, Math.round(x)) + 2;
      const length = band.top - top;
      glow(g, glowOf(26, 0.62), x, top + length * 0.62, 0.75 * strength * (options.grown ?? 1));
      g.globalAlpha = Math.min(1, strength);
      drawLight(g, Math.round(x), top, band.top, ticks, { ...options, quiet });
      g.globalAlpha = 1;
    };
    drawWay(ghost.x, ghost.strength, { kind: "faint" });
    drawWay(plan.moon.x, moonlight, { kind: "moon" });
    if (!light.key) return;
    if (held.place === "master") {
      // Its knob lies below the scale, so the light floats between the two.
      const { bottom: top } = layout.scale;
      glow(g, glowOf(24, 0.7), light.x, (top + held.knob.y) / 2, 0.8 * light.strength);
      glow(g, glowOf(19), held.knob.x, held.knob.y, 0.7 * light.strength);
      const words = masterWords(held);
      calmWords(g, words);
      g.globalAlpha = light.strength;
      drawLight(g, Math.round(light.x), top, held.knob.y - 4, ticks, { quiet: words });
      drawTail(g, light.x, band.bottom + 1);
      g.globalAlpha = 1;
      return;
    }
    const dye = dyeOf(held, sounds);
    g.globalAlpha = light.strength;
    drawBarOnWater(
      g,
      shore,
      held.bar.from,
      held.bar.to,
      layout.width,
      [blend(dye, NIGHT, 0.35), blend(dye, NIGHT, 0.5), "#28342c"],
      ticks,
    );
    g.globalAlpha = 1;
    const fall = held.place === "row" ? fallOf(held) : 0;
    const grown = still ? 1 : clamp((sinceTaken - fall) / 0.34, 0, 1);
    if (grown > 0) drawWay(light.x, light.strength, { grown });
    if (grown === 1) {
      g.globalAlpha = light.strength;
      drawTail(g, light.x, band.bottom + 1);
      g.globalAlpha = 1;
    } else if (grown === 0 && held.place === "row") {
      const down = (sinceTaken / fall) ** 2;
      g.fillStyle = "#d08d43";
      g.fillRect(Math.round(held.knob.x), Math.round(mix(held.knob.y, shore, down)), 1, 3);
    }
  }

  /** The number below the needle, and the two words of the master volume, above its bar. */
  function masterWords({ knob, needle }) {
    const [, name, value] = footWords;
    const row = { top: knob.y - 22, bottom: knob.y - 6 };
    const { bottom } = layout.scale;
    return [
      { left: needle.x - 12, right: needle.x + 12, top: band.bottom + 3, bottom: bottom - 3 },
      { ...name, ...row },
      { ...value, ...row },
    ];
  }

  /** Small lights that come and go on the water, more of them where water plays. */
  function drawGlints(g, ticks) {
    const { width, height } = layout;
    const { shore } = plan;
    const count = Math.round((width / 14) * (1 + 2 * weather.water));
    g.globalAlpha = lamp;
    for (let i = 0; i < count; i++) {
      const at = ticks * 0.03 + hash(i * 5);
      if (at % 1 >= 0.5) continue;
      const y = shore + 4 + hash(i + 3) * (height - shore - 8);
      const x = hash(i * 9 + Math.floor(at)) * width;
      if (touchesWords(footWords, x, y, 5 + (i % 7))) continue;
      g.fillStyle = i % 5 < 3 * weather.water ? "#22332b" : "#1b2822";
      g.fillRect(Math.round(x), Math.round(y), 5 + (i % 7), 1);
    }
    g.globalAlpha = 1;
  }

  function drawKey(g, ticks) {
    const { x, y, r } = layout.play;
    glow(g, glowOf(r + 11, 0.95), x - 5, y - 5, 0.42 * lamp);
    for (const [isLit, strength] of [
      [false, 1],
      [true, lamp],
    ]) {
      if (strength < 0.02) continue;
      const rim = keep(`rim ${r} ${isLit}`, () => rimLayer(r, 6 / layout.px, isLit));
      g.globalAlpha = strength;
      g.drawImage(rim, x - r - 6, y - r - 6);
    }
    g.globalAlpha = 1;
    g.fillStyle = "#1f2b25";
    for (let i = 0; i < 2; i++) {
      const sway = Math.round(Math.sin(ticks / 14 + i * 2) * lamp);
      g.fillRect(x - 8 + i * 3 + sway, y + r + 2 + i * 2, 16 - i * 6, 1);
    }
  }

  /** On a phone that lies on its side the keys stand over the hills. */
  function darkenKeys(g) {
    const { right } = layout.column;
    const top = plan.shore - 26;
    g.fillStyle = NIGHT;
    g.globalAlpha = 0.16;
    for (let i = 0; i < 4; i++) g.fillRect(right, top + i * 3, layout.width - right, layout.height);
    g.globalAlpha = 1;
  }

  /**
   * Words on the water: no light behind them. What is as dark as the water stays as it is, so
   * there is no box to be seen, and the light ends in steps.
   */
  function calmWords(g, quiet) {
    g.globalCompositeOperation = "darken";
    const land = plan.shore + 2;
    CALM.forEach((color, i) => {
      const out = CALM.length - 1 - i;
      for (const { left, top, right, bottom } of quiet) {
        const x = Math.floor(left) - 1 - out * 2;
        const width = Math.ceil(right) + 1 + out * 2 - x;
        const from = Math.floor(top) - out;
        const low = Math.ceil(bottom) + out;
        // The scale keeps its own ground, and the shore its grass.
        const to = top < band.top ? Math.min(low, band.top) : low;
        g.fillStyle = color;
        if (to > Math.max(from, land))
          g.fillRect(x, Math.max(from, land), width, to - Math.max(from, land));
        g.fillStyle = CALM_LAND;
        if (out === 3 && from < land) g.fillRect(x, from, width, Math.min(to, land) - from);
      }
    });
    g.globalCompositeOperation = "source-over";
  }

  return {
    layout: paint,
    draw(g, frame) {
      const { time, sounds, still, step, rows, held, quiet } = frame;
      const ticks = time * TICKS;
      for (const name in weather) {
        const sum = sounds.reduce(
          (total, { category, level, drift }) =>
            WEATHER[name].includes(category) ? total + Math.sqrt(level * drift) : total,
          0,
        );
        const goal = Math.min(1, sum);
        weather[name] = still ? goal : approach(weather[name], goal, step, 0.2);
      }
      // Rows that go on below the foot have no air under them.
      const air = rows
        ? clamp((layout.foot.top - rows.bottom) * 2, 0, BELOW_ROWS_PX / layout.px)
        : 0;
      const rowsEnd = rows ? rows.bottom - air : 0;
      follow(frame, rowsEnd);

      const { left, right } = layout.column;
      const isHidden = (x, y) =>
        (rows && y > rows.top - 3 && y < rowsEnd && x > left - 1 && x < right) ||
        layout.words.some(
          (box) => x > box.left - 3 && x < box.right + 3 && y > box.top - 8 && y < box.bottom + 2,
        );

      drawSky(g, ticks);
      g.drawImage(farHill, 0, 0);
      if (weather.noise > 0.02) drawMist(g, ticks);
      g.drawImage(nearHill, 0, 0);
      drawWeather(g, { ticks, isHidden });
      drawKeeper(g, ticks);
      if (plan.dusk > 0) {
        g.globalAlpha = plan.dusk;
        g.fillStyle = NIGHT;
        g.fillRect(0, 0, layout.width, plan.shore);
        g.globalAlpha = 1;
      }
      darkenRows(g, rows, rowsEnd);
      if (held && held.place !== "master") {
        glow(g, glowOf(19), held.knob.x, held.knob.y, 0.9 * light.strength * held.seen);
      }
      g.drawImage(pond, 0, 0);
      drawGlints(g, ticks);
      drawHand(g, { held, playing: frame.playing, still, ticks, sounds, quiet });
      calmWords(g, quiet);
      if (layout.shape === "side") darkenKeys(g);
      drawKey(g, ticks);
    },
  };
}
