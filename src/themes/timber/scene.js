import { approach, clamp, hash, mix } from "../kit/math";
import { cloudLayer, FLAME_PICTURES, flameLayer, glowLayer } from "../kit/nature";
import { CAT, KEEPER_SITTING, PALETTE, spriteLayer } from "../kit/sprites";
import { chimneyOf, lanternOf, lanternLayer, windowLayer, windowsOf } from "./cabin";
import { moonLayer } from "./moon";
import { alongRoom } from "./room";
import { logEndLayer, sampleLayer } from "./timbers";
import { paintLand, paintSky, plan } from "./valley";

const MOON = ["#8a5226", "#a56a32", "#b67e3e", "#c08c4a"];
const CLOUD = ["#2a2f24", "#1f2720", "#3f2d1d"];
const FLAME = ["#9a5829", "#bf7a38", "#d08d43"];
const DROP = "#2e463e";
const SPLASH = "#3f5b51";
const RING = "#22302a";

/** CSS px, as in dial.css, bars.css and row-room.js. */
const LINE = 46;
const BAR = 16;
const FACE = 48;
/** How long a bar takes to open, s. */
const ROOM = 0.62;
/** How lights, fire and rain follow, s. */
const PACE = 0.15;

/**
 * Timbers lie across a valley at night; a log house stands below, under the logo's crescent.
 * The controls draw the timbers (timber.css). Here is what lies behind them, and the keeper,
 * who sits on the one of the master volume.
 *
 * What lives is kept low, between the words of the foot, where no row ever comes.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  const glowOf = (radius, light) => kit.bake(glowLayer(radius, { light }));
  const moonlight = glowOf(32, [14, 8, 3]);
  const warmth = glowOf(40, [14, 7, 2]);
  const windowLight = kit.bake(windowLayer());
  const lanternLight = kit.bake(lanternLayer());
  // With a lighter band his cap stands out from the wood.
  const palette = { ...PALETTE, 4: PALETTE[8] };
  const awake = kit.bake(spriteLayer(KEEPER_SITTING, { palette }));
  const asleep = kit.bake(spriteLayer(nodding(KEEPER_SITTING), { palette }));
  const cat = kit.bake(spriteLayer(CAT, { palette: { ...PALETTE, z: "#aba68e" } }));
  /** @type {Map<string, CanvasImageSource>} */
  const flames = new Map();

  /** What follows its goal, by name. @type {Record<string, number>} */
  const now = {};
  /** The bar of the master volume, on its way open or closed. */
  const ride = {};
  let layout;
  let place;
  let still;
  let log;

  // Of the picture that is being drawn.
  /** @type {CanvasRenderingContext2D} */
  let g;
  /** @type {import("../scene-types").Frame} */
  let frame;
  /** In the picker there are no controls, so the scene has to show a timber itself. */
  let isSample;
  /** Boxes with words in them. */
  let words;
  /** How far down the rows come. */
  let lowest;

  function follow(name, goal) {
    now[name] = frame.still ? goal : approach(now[name] ?? goal, goal, frame.step, PACE);
    return now[name];
  }

  /** Opens and closes with the bar of the master volume, along the same curve. */
  function open(goal) {
    if (frame.still || ride.to === undefined)
      Object.assign(ride, { from: goal, to: goal, since: 0 });
    else if (ride.to !== goal) Object.assign(ride, { from: now.opened, to: goal, since: 0 });
    else ride.since += frame.step;
    now.opened = mix(ride.from, ride.to, alongRoom(ride.since / ROOM));
  }

  function image(picture, x, y, strength = 1) {
    if (strength <= 0) return;
    g.globalAlpha = strength;
    g.drawImage(picture, Math.round(x), Math.round(y));
    g.globalAlpha = 1;
  }

  /** @param {number} radius of the pool of light @param {number} [flat] below 1 for the ground */
  function glow(light, x, y, radius, strength, flat = 1) {
    if (strength <= 0 || radius < 2) return;
    const across = Math.round(radius);
    const down = Math.round(radius * flat);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = strength;
    g.drawImage(light, Math.round(x) - across, Math.round(y) - down, across * 2, down * 2);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  function dot(x, y, color, width = 1, height = 1) {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), width, height);
  }

  /** The loudest of these kinds of sound, with its drift, 0 to 1. */
  const loudness = (category) =>
    Math.max(
      0,
      ...frame.sounds
        .filter((sound) => sound.category === category)
        .map(({ level, drift }) => clamp(level * drift, 0, 1)),
    );

  /** Whether there are neither words nor rows in front of it. */
  function isFree({ left, top, right, bottom }) {
    const { column } = layout;
    if (top < lowest + 3 && left < column.right && right > column.left) return false;
    return !words.some(
      (box) =>
        left < box.right + 2 &&
        right > box.left - 2 &&
        top < box.bottom + 1 &&
        bottom > box.top - 1,
    );
  }

  function findWords() {
    const { quiet, held } = frame;
    const { column, foot, px } = layout;
    words = [...quiet];
    if (!held || held.place === "master" || isSample) return;
    // The line of the bar in hand begins with its name, and ends with its buttons.
    const line = { top: foot.top + 4 / px, bottom: foot.top + (LINE - 4) / px };
    const actions = quiet.find((box) => box.top > foot.top - 2 && box.top < line.bottom);
    const right = actions?.right ?? mix(column.left, column.right, 0.42);
    words.push({ ...line, left: column.left, right });
  }

  function drawSky() {
    const { moon } = place;
    const { rows, time } = frame;
    image(still.sky, 0, 0);
    // Rows can be scrolled over the moon: it goes before they come.
    const apart =
      rows && moon.x - moon.r < layout.column.right
        ? Math.max(rows.top - moon.y - moon.r, moon.y - moon.r - rows.bottom)
        : moon.r;
    const shines = clamp(1 + apart / (moon.r * 1.4), 0, 1);
    if (shines === 0) return;
    for (const { x, y, picture, seed } of still.clouds) {
      image(picture, x + 5 + 5 * Math.sin(time / 90 + seed), y, shines);
    }
    glow(moonlight, moon.x, moon.y, moon.r + 16, 0.8 * shines);
    image(still.disc, moon.x - moon.r, moon.y - moon.r, shines);
  }

  /** Somebody is in while it plays; at rest the lamps are turned down. */
  function drawHouse() {
    const { playing, resting, time } = frame;
    still.windows.forEach((pane, i) => {
      const goal = playing && isFree(pane) ? (resting ? 0.6 : 1) : 0;
      const light = follow(`window ${i}`, goal);
      if (light < 0.02) return;
      const x = (pane.left + pane.right) / 2;
      glow(warmth, x, (pane.top + pane.bottom) / 2, 17, 0.7 * light);
      image(windowLight, pane.left, pane.top, light);
      if (i === 2) return;
      g.globalAlpha = 0.6 * light;
      for (let k = 0; k < 4; k++) {
        const sway = 1.4 * Math.sin(time / 1.6 + k * 2 + x);
        dot(x - 5 + k + sway, place.shore + 7 + k * 2, k % 2 ? "#2b2318" : "#3a2b1a", 11 - k * 2);
      }
      g.globalAlpha = 1;
    });

    // The lantern at the door burns always.
    const { left, top } = still.lantern;
    const shows = follow("lantern", isFree(still.lantern) ? 1 : 0);
    glow(warmth, left + 1, top + 3, 10, 0.55 * shows);
    image(lanternLight, left, top, shows);

    const { x, y } = still.chimney;
    const smokes = follow(
      "smoke",
      playing && isFree({ left: x - 14, top: y - 26, right: x + 4, bottom: y }) ? 1 : 0,
    );
    if (smokes < 0.02) return;
    for (let i = 0; i < 6; i++) {
      const up = (time / 14 + i / 6) % 1;
      const size = 2 + Math.round(up * 3);
      g.globalAlpha = 0.5 * smokes * Math.min(1, up * 6) * (1 - up);
      dot(x - size / 2 - 9 * up * up + 1.5 * Math.sin(up * 7), y - 2 - up * 24, "#55594b", size, 2);
    }
    g.globalAlpha = 1;
  }

  /** Lays a row of dark over the picture. */
  function stretch(row, top, down, strength) {
    g.globalAlpha = strength;
    g.drawImage(row, 0, top, layout.width, down);
    g.globalAlpha = 1;
  }

  /** Behind the rows the valley steps back into the dark, with a soft edge. */
  function darken({ top, bottom }, strength, soft) {
    const from = Math.round(top);
    const to = Math.round(bottom);
    for (let i = 1; i <= soft; i++) {
      const less = strength * (1 - i / (soft + 1));
      stretch(still.shade, from - i, 1, less);
      stretch(still.shade, to + i - 1, 1, less);
    }
    stretch(still.shade, from, to - from, strength);
  }

  /** And behind the line of the bar in hand. */
  function darkenLine() {
    const held = isSample ? null : frame.held;
    const shows = follow("line", held && held.place !== "master" ? 1 : 0);
    if (shows < 0.02) return;
    const { column, foot, px } = layout;
    const goal = shows > 0.5 && held ? words.at(-1).right : (now.end ?? column.right);
    const end = follow("end", goal);
    g.fillStyle = kit.colors.background;
    g.globalAlpha = 0.17 * shows;
    for (let out = 0; out < 8; out++) {
      const left = column.left - (column.left > 0 ? out : 0);
      const top = foot.top + 12 / px - out;
      g.fillRect(
        Math.round(left),
        Math.round(top),
        Math.round(end + out - left),
        Math.round((LINE - 24) / px + 2 * out),
      );
    }
    g.globalAlpha = 1;
  }

  /** Rain falls only where there are no words, onto the clearing, the roof and the pond. */
  function drawRain() {
    const { playing, time } = frame;
    const goal = playing ? Math.max(loudness("rain"), 0.8 * loudness("thunder")) : 0;
    const strength = Math.sqrt(follow("rain", goal));
    if (strength < 0.06) return;
    const { width, height, column, shape } = layout;
    const { ridge, ground, shore, gap } = place;
    const top = Math.max(0, ridge - 10);
    for (let i = 0; i < width * 0.45 * strength; i++) {
      const lands = shore - 3 - (shore - ground + 6) * hash(i + 3);
      const path = lands - top + 8;
      const fallen = hash(i + 1) * path + time * (24 + 12 * hash(i + 21));
      const turn = Math.floor(fallen / path);
      const y = top + (fallen % path);
      const x = hash(i * 7 + turn * 13) * width - (y - top) * 0.08;
      if (shape === "side" && x > column.right) continue;
      const inColumn = x > column.left - 3 && x < column.right + 3;
      // Below the house lie the words of the master volume.
      if (inColumn && y > ground - 4 && (x < gap.left || x > gap.right)) continue;
      if (!isFree({ left: x, top: y - 2, right: x + 1, bottom: y + 5 })) continue;
      if (y < lands) {
        dot(x, y, i % 3 ? DROP : SPLASH, 1, Math.min(3 + (i % 3), Math.ceil(lands - y)));
      } else {
        dot(x - 1, lands - 1, SPLASH);
        dot(x + 1, lands - 1, SPLASH);
      }
    }
    for (let i = 0; i < width / 20; i++) {
      const at = time * 0.6 + hash(i + 80);
      const turn = Math.floor(at);
      const size = 1 + Math.round((at % 1) * 5);
      const x = hash(i * 11 + turn * 3) * width;
      const y = shore + 9 + hash(i * 5 + turn * 7) * (height - shore - 12);
      dot(x - size, y, RING, 2);
      dot(x + size - 1, y, RING, 2);
    }
  }

  /** It burns only with the sound of a fire, as high as that is loud. */
  function drawFire(timber) {
    const loud = follow("fire", loudness("fire"));
    if (loud < 0.004) return;
    const burns = follow("burns", frame.playing ? 1 : 0);
    const size = Math.sqrt(loud);
    const { x, most, beside } = place.fire;
    const y = beside ? place.fire.y : Math.round(timber) - 2;
    const tall = Math.max(6, Math.round(most * (0.34 + 0.66 * size)));
    const half = Math.round(most * 0.3) + 2;
    // An opened timber stands before it.
    const seen = beside ? 1 : 1 - now.opened;
    glow(warmth, x, y - 1, 14 + (12 + 20 * size) * burns, 0.8 * seen, 0.45);
    glow(warmth, x, y - tall * 0.4, 8 + 13 * size, 0.7 * burns * seen);
    for (let i = 0; i < 7; i++) {
      const at = (i / 6) * Math.PI;
      const stoneX = x + Math.cos(at) * (half + 3) - 1;
      const stoneY = y + Math.sin(at) * 2;
      dot(stoneX, stoneY, "#2c302a", 4, 3);
      dot(stoneX, stoneY, "#403e34", 3);
    }
    dot(x - half + 1, y, "#4e3b2a", 2 * half - 1, 2);
    dot(x - half + 3, y - 2, "#372a1f", 2 * half - 4, 2);
    dot(x - half, y - 1, "#6b5239", 3, 2);
    dot(x + half - 2, y - 1, "#6b5239", 3, 2);
    for (const [i, j] of [
      [-5, 0],
      [-1, -1],
      [3, 0],
      [1, 1],
    ]) {
      dot(x + i, y + j, "#7a4422", 2);
    }
    if (burns < 0.02) return;
    const picture = Math.floor(frame.time * 2.5) % FLAME_PICTURES;
    const key = `${tall}/${picture}`;
    if (!flames.has(key)) flames.set(key, kit.bake(flameLayer(tall, picture, FLAME)));
    const shape = flames.get(key);
    image(shape, x - shape.width / 2, y - tall + 1, burns);
  }

  /** He sits on the timber at the foot and rides up when it opens. At night he nods off. */
  function drawKeeper(timber) {
    const { resting, playing, time, sounds } = frame;
    const seat = isSample ? 12 : place.seat;
    const nods = resting || (playing && time % 23 > 21);
    const deck = Math.round(timber - (now.opened * FACE) / layout.px);
    image(nods ? asleep : awake, seat, deck - 15);
    if (sounds.some(({ category }) => category === "purr")) image(cat, seat - 9, deck - 6);
  }

  /** Play is the sawn end of a log in the pond. */
  function drawLog() {
    const { x, y, r } = layout.play;
    const { playing, time } = frame;
    image(playing ? log.lit : log.dark, x - r, y - r);
    for (let i = 0; i < 3; i++) {
      const sway = playing ? Math.sin(time * 0.6 + i * 2) : 0;
      dot(x - 10 + sway + i * 3, y + r + 2 + i * 2, RING, 20 - i * 6);
    }
  }

  /** One row of dark, to be stretched downward: soft at the sides where the valley goes on. */
  function shade(width, { left, right }) {
    const row = kit.surface(width, 1);
    const color = kit.colors.background;
    const soft = 12;
    row.g.fillStyle = color;
    row.g.fillRect(left, 0, right - left, 1);
    for (let i = 1; i < soft; i++) {
      row.g.globalAlpha = 1 - i / soft;
      row.g.fillRect(left - i, 0, 1, 1);
      row.g.fillRect(right + i - 1, 0, 1, 1);
    }
    return row.image;
  }

  return {
    layout(next) {
      layout = next;
      place = plan(next);
      const { width, logo, column, shape, px } = next;
      const { moon, beside, cabin, ground } = place;
      const name =
        shape === "side"
          ? { left: column.right, right: width, bottom: logo.y + logo.r + 30 }
          : {
              left: logo.x - logo.r - 4,
              right: logo.x + logo.r + Math.round(170 / px),
              bottom: logo.y + logo.r + 6,
            };
      // Clouds only sway: none ever comes behind the name.
      const cloud = (x, y, length, seed) => ({
        x: Math.max(shape === "side" ? 0 : name.right + 4, Math.round(x)),
        y: Math.round(y),
        picture: kit.bake(cloudLayer(length, CLOUD, seed)),
        seed,
      });
      still = {
        sky: kit.bake(
          paintSky(next, place, (x, y) => x > name.left && x < name.right && y < name.bottom),
        ),
        land: kit.bake(paintLand(next, place)),
        disc: kit.bake(moonLayer(moon.r, MOON)),
        clouds: [
          cloud(moon.x - moon.r - 30, moon.y + moon.r * 0.6 - 4, beside ? 46 : 38, 3),
          cloud(moon.x - moon.r - 42, moon.y - moon.r * 0.5 - 4, 24, 8),
          ...(beside ? [cloud(moon.x + moon.r + 8, moon.y - 24, 52, 11)] : []),
        ],
        shade: shade(width, column),
        // On a phone on its side the keys stand before the hills.
        rail: shape === "side" ? shade(width, { left: column.right + 16, right: width }) : null,
        windows: windowsOf(cabin, ground),
        chimney: chimneyOf(cabin, ground),
        lantern: lanternOf(cabin, ground),
      };
      log = {
        lit: kit.bake(logEndLayer(next.play.r, true)),
        dark: kit.bake(logEndLayer(next.play.r, false)),
      };
    },

    draw(context, nextFrame) {
      g = context;
      frame = nextFrame;
      isSample = frame.held?.key === "sample";
      const { rows, held, master, resting } = frame;
      const { px, height } = layout;
      lowest = rows?.bottom ?? -Infinity;
      findWords();
      // On a low screen there is a little air below the bar (bars.css).
      const air = height * px <= 500 ? 8 : 0;
      let { timber } = place;
      if (master) timber = master.bottom - (BAR + air) / px;
      else if (isSample) timber = layout.foot.top + 15;
      open(held?.place === "master" ? 1 : 0);

      drawSky();
      image(still.land, 0, 0);
      if (still.rail) stretch(still.rail, 0, height, 0.4);
      drawHouse();
      const inHand = follow("in hand", held && !isSample ? 1 : 0);
      if (rows) darken(rows, (resting ? 0.3 : 0.42) + 0.16 * inHand, 9);
      darkenLine();
      drawRain();
      drawFire(timber);
      drawKeeper(timber);
      drawLog();
      if (isSample) image(kit.bake(sampleLayer(layout.width, held.knob.x)), 0, timber - 1);
    },
  };
}

/** The keeper with his head a little lower and his eyes closed. */
const nodding = (rows) => [
  " ".repeat(13),
  ...rows.slice(0, 9).map((row, y) => (y === 6 ? row.replaceAll("hi", "jj") : row)),
  ...rows.slice(10),
];
