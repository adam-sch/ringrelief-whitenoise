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
  waterBand,
} from "./pond";
import {
  HUT,
  hutLayer,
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
/** Nothing behind words gets brighter than this. */
const UNDER_WORDS = "#5c3a2a";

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

  /** 1 while it plays, 0 when paused: windows, lantern, fire and moonlight on the key. */
  let lamp = 0;
  /** How far a sheet has taken the place of the rows. */
  let cover = 0;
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
    layout = next;
    plan = planValley(next);
    const { width, height, scale, px } = next;
    const far = paintFarHill(plan);
    const near = paintNearHill(plan);
    sky = kit.bake(paintSky(plan, next.words));
    farHill = kit.bake(far);
    nearHill = kit.bake(near);
    pond = kit.bake(paintPond(plan, height, far, near));
    band = {
      top: scale.top - 2,
      bottom: scale.top + Math.round(BAND_PX / px) + 2,
    };
    band.height = band.bottom - band.top;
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
   * How much of something is there when the rows come down to it: what they would cut to a
   * stray slice goes before they reach `top`.
   */
  const freeOf = (top, rowsEnd, isBeside = plan.wide) =>
    isBeside ? 1 : clamp((top - rowsEnd) / 6, 0, 1) * (1 - cover);

  function drawSky(g, { ticks, rowsEnd }) {
    const { moon } = plan;
    g.drawImage(sky, 0, 0);
    const image = (veiled) => keep(`moon ${moon.r} ${veiled}`, () => moonLayer(moon.r, veiled));
    // Cut by the rows it would be a stray slice, so it goes before they reach it.
    const free = freeOf(moon.y - moon.r + 5, rowsEnd, plan.isBeside);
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
      [-20, 0.55, 64, 8, 14, 1],
      [-30, -0.05, 58, 21, 6, veil],
      [-22, -0.75, 40, 27, 5, veil],
    ];
    for (const [dx, dy, wide, seed, sway, strength] of clouds) {
      if (strength < 0.02 || (plan.moon.r < 11 && dx === -74)) continue;
      const cloud = keep(`cloud ${wide}`, () =>
        cloudLayer(wide, ["#2e3327", "#232c23", "#4a3420"], seed),
      );
      g.globalAlpha = strength;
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

  function drawWeather(g, { ticks, rowsEnd, isHidden }) {
    const { moon, width, tall, wide } = plan;
    if (weather.rain > 0.02) {
      const cloud = {
        x: (wide ? moon.x - 70 : width * 0.2) + Math.sin(ticks / 90) * 2,
        y: moon.y - 2 - 9 * Math.max(0, 1.6 - tall),
        width: 72 + 2 * Math.round(weather.rain * 10),
      };
      const shown = Math.min(1, weather.rain * 4);
      if (lamp > 0.05) {
        g.globalAlpha = lamp * shown;
        drawRain(g, plan, weather.rain, cloud, ticks, isHidden);
      }
      g.globalAlpha = shown;
      const image = keep(`rain ${cloud.width}`, () => rainCloudLayer(cloud.width));
      g.drawImage(image, Math.round(cloud.x - cloud.width / 2), Math.round(cloud.y - 14));
      g.globalAlpha = 1;
    }
    const burning = Math.min(1, weather.fire * 4) * freeOf(plan.fire.y - 8, rowsEnd);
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
  function drawKeeper(g, { ticks, rowsEnd }) {
    const { hut, keeper } = plan;
    drawHut(g, ticks, freeOf(hut.y - 18, rowsEnd));
    const free = freeOf(keeper.y + 8, rowsEnd);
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
    if (!needle) {
      part(band.water, layout.column.left, layout.column.right);
      return;
    }
    part(band.water, needle.from, needle.to);
    if (held.on) part(fillOf(dye), needle.fillFrom, needle.fillTo);
  }

  /** Lets go of the light of what was in hand before, and lights the new one. */
  function follow({ held, playing, resting, covered, still, step, dragging }) {
    const ease = (value, goal, pace = 0.2) => (still ? goal : approach(value, goal, step, pace));
    lamp = ease(lamp, playing ? (resting ? RESTING_LAMP : 1) : 0);
    cover = ease(cover, covered ? 1 : 0, 0.12);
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

    g.globalCompositeOperation = "lighter";
    for (const ring of rings) {
      // Paused, the pictures end soon after the hand does, and so must the rings.
      drawRing(g, ring, playing ? 1 : clamp(1 - ring.age / 0.7, 0, 1));
    }
    g.globalCompositeOperation = "source-over";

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
      const y = (band.bottom + held.knob.y) / 2;
      glow(g, glowOf(24, 0.7), light.x, y, 0.8 * light.strength);
      glow(g, glowOf(19), held.knob.x, held.knob.y, 0.7 * light.strength);
      g.globalAlpha = light.strength;
      drawLight(g, Math.round(light.x), band.bottom + 1, held.knob.y - 3, ticks, { kind: "low" });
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
      drawTail(g, light.x, band.bottom + 1, ticks);
      g.globalAlpha = 1;
    } else if (grown === 0 && held.place === "row") {
      const down = (sinceTaken / fall) ** 2;
      g.fillStyle = "#d08d43";
      g.fillRect(Math.round(held.knob.x), Math.round(mix(held.knob.y, shore, down)), 1, 3);
    }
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
      g.fillStyle = i % 5 < 3 * weather.water ? "#22332b" : "#1b2822";
      g.fillRect(Math.round(hash(i * 9 + Math.floor(at)) * width), Math.round(y), 5 + (i % 7), 1);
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

  /** Words on the water: the light is held down behind them. */
  function calmWords(g, quiet) {
    g.globalCompositeOperation = "darken";
    g.fillStyle = UNDER_WORDS;
    for (const { left, top, right, bottom } of quiet) {
      const x = Math.floor(left) - 2;
      const y = Math.floor(top) - 2;
      g.fillRect(x, y, Math.ceil(right) + 2 - x, Math.ceil(bottom) + 2 - y);
    }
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
      follow(frame);

      // Rows that go on below the foot have no air under them.
      const air = rows
        ? clamp((layout.foot.top - rows.bottom) * 2, 0, BELOW_ROWS_PX / layout.px)
        : 0;
      const rowsEnd = rows ? rows.bottom - air : 0;
      const { left, right } = layout.column;
      const isHidden = (x, y) =>
        (rows && y > rows.top - 3 && y < rowsEnd && x > left - 1 && x < right) ||
        layout.words.some(
          (box) => x > box.left - 3 && x < box.right + 3 && y > box.top - 8 && y < box.bottom + 2,
        );

      drawSky(g, { ticks, rowsEnd });
      g.drawImage(farHill, 0, 0);
      if (weather.noise > 0.02) drawMist(g, ticks);
      g.drawImage(nearHill, 0, 0);
      drawWeather(g, { ticks, rowsEnd, isHidden });
      drawKeeper(g, { ticks, rowsEnd });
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
