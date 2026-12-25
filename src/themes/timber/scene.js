import { approach, clamp, hash, mix } from "../kit/math";
import { cloudLayer, FLAME_PICTURES, flameLayer, glowLayer } from "../kit/nature";
import { CAT, KEEPER_SITTING, PALETTE, spriteLayer } from "../kit/sprites";
import { chimneyOf, houseBox, lanternOf, lanternLayer, windowLayer, windowsOf } from "./cabin";
import { moonLayer } from "./moon";
import { alongRoom } from "./room";
import { logEndLayer, sampleLayer } from "./timbers";
import { paintHouse, paintLand, paintSky, paintStars, plan } from "./valley";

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
/** The rows have this much air below the last one; when one of them is open, less of it. */
const AIR = 36;
const AIR_OPEN = 12;
/** How long a bar takes to open, s. */
const ROOM = 0.62;
/** How lights, fire and rain follow, and how things come and go, s. */
const PACE = 0.15;
const CALM = 0.2;

/**
 * Timbers lie across a valley at night; a log house stands below, under the logo's crescent.
 * The controls draw the timbers (timber.css). Here is what lies behind them, and the keeper,
 * who sits on the one of the master volume.
 *
 * What lives is kept low, between the words of the foot, where no row ever comes. And a thing
 * is either there or not: when rows, a sheet or words reach the house or the moon, the whole of
 * it goes (`drawWhole`). Then the keeper has a lantern with him.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  const glowOf = (radius, light) => kit.bake(glowLayer(radius, { light }));
  const moonlight = glowOf(32, [14, 8, 3]);
  const warmth = glowOf(40, [14, 7, 2]);
  const windowLight = kit.bake(windowLayer());
  const lanternLight = kit.bake(lanternLayer());
  const hisLantern = kit.bake(spriteLayer(HIS_LANTERN));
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
  /** Where the rows are, without the air below them. @type {import("../scene-types").Box | null} */
  let taken;
  /** Boxes with words in them. */
  let words;
  /** One of them. @type {import("../scene-types").Box | null} */
  let line;
  /** How much there is of the thing that is being drawn, 0 to 1. */
  let part = 1;

  function follow(name, goal, pace = PACE) {
    now[name] = frame.still ? goal : approach(now[name] ?? goal, goal, frame.step, pace);
    return now[name];
  }

  /** Draws all of a thing, or nothing; from one to the other it fades as one. */
  function drawWhole(name, isThere, paint) {
    part = follow(name, isThere ? 1 : 0, CALM);
    if (part > 0.02) paint();
    part = 1;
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
    g.globalAlpha = strength * part;
    g.drawImage(picture, Math.round(x), Math.round(y));
    g.globalAlpha = 1;
  }

  /** @param {number} radius of the pool of light @param {number} [flat] below 1 for the ground */
  function glow(light, x, y, radius, strength, flat = 1) {
    if (strength <= 0 || radius < 2) return;
    const across = Math.round(radius);
    const down = Math.round(radius * flat);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = strength * part;
    g.drawImage(light, Math.round(x) - across, Math.round(y) - down, across * 2, down * 2);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  function dot(x, y, color, width = 1, height = 1, strength = 1) {
    g.globalAlpha = strength * part;
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), width, height);
    g.globalAlpha = 1;
  }

  /** The loudest of these kinds of sound, with its drift, 0 to 1. */
  const loudness = (category) =>
    Math.max(
      0,
      ...frame.sounds
        .filter((sound) => sound.category === category)
        .map(({ level, drift }) => clamp(level * drift, 0, 1)),
    );

  /** Whether there are no words, no rows and no sheet in front of it. */
  function isFree(box) {
    const { sheet } = frame;
    const meets = (other, aside, above) =>
      box.left < other.right + aside &&
      box.right > other.left - aside &&
      box.top < other.bottom + above &&
      box.bottom > other.top - above;
    if (taken && meets(taken, 0, 2)) return false;
    if (sheet && meets(sheet, 0, 0)) return false;
    return !words.some((other) => meets(other, 2, 1));
  }

  function findRows() {
    const { rows, held } = frame;
    const { column, foot, px } = layout;
    if (!rows) return null;
    const goOn = rows.bottom > foot.top - 1;
    const air = goOn ? 0 : (held?.place === "row" ? AIR_OPEN : AIR) / px;
    return { ...column, top: rows.top, bottom: Math.max(rows.top, rows.bottom - air) };
  }

  /** The line of the bar in hand at the foot, from its name to its last button. */
  function findLine() {
    const { quiet, held } = frame;
    const { column, foot, px } = layout;
    if (!held || held.place === "master" || isSample) return null;
    const bottom = foot.top + LINE / px;
    const rights = quiet
      .filter((box) => box.top > foot.top - 2 && box.top < bottom)
      .map((box) => box.right);
    if (rights.length === 0) return null;
    return { left: column.left, top: foot.top + 4 / px, right: Math.max(...rights), bottom };
  }

  /** There are none behind rows; on a large screen they only grow pale there. */
  function drawStars() {
    const { stars } = still;
    const { width, height } = stars;
    if (!taken || layout.shape === "wide") {
      image(stars, 0, 0);
      return;
    }
    const top = clamp(Math.floor(taken.top), 0, height);
    const bottom = clamp(Math.ceil(taken.bottom), 0, height);
    const cut = (x, y, across, down) => {
      if (across > 0 && down > 0) g.drawImage(stars, x, y, across, down, x, y, across, down);
    };
    cut(0, 0, width, top);
    cut(taken.right, top, width - taken.right, bottom - top);
    cut(0, bottom, width, height - bottom);
  }

  function drawSky() {
    const { x: middle, y: height, r } = place.moon;
    const { time } = frame;
    image(still.sky, 0, 0);
    drawStars();
    const box = { left: middle - r, top: height - r, right: middle + r, bottom: height + r };
    drawWhole("moon", isFree(box), () => {
      for (const { x, y, picture, seed } of still.clouds) {
        image(picture, x + 5 + 5 * Math.sin(time / 90 + seed), y);
      }
      glow(moonlight, middle, height, r + 16, 0.8);
      image(still.disc, box.left, box.top);
    });
  }

  /** Somebody is in while it plays; at rest the lamps are turned down. */
  function drawHouse() {
    const { playing, resting, time } = frame;
    image(still.house, still.box.left, still.box.top);
    const light = follow("windows", playing ? (resting ? 0.6 : 1) : 0);
    if (light > 0.02) {
      still.windows.forEach((pane, i) => {
        const x = (pane.left + pane.right) / 2;
        glow(warmth, x, (pane.top + pane.bottom) / 2, 17, 0.7 * light);
        image(windowLight, pane.left, pane.top, light);
        if (i === 2) return;
        for (let k = 0; k < 4; k++) {
          const sway = 1.4 * Math.sin(time / 1.6 + k * 2 + x);
          const color = k % 2 ? "#2b2318" : "#3a2b1a";
          dot(x - 5 + k + sway, place.shore + 7 + k * 2, color, 11 - k * 2, 1, 0.6 * light);
        }
      });
    }

    // The lantern at the door burns always.
    const { left, top } = still.lantern;
    glow(warmth, left + 1, top + 3, 10, 0.55);
    image(lanternLight, left, top);

    const { x, y } = still.chimney;
    const smokes = follow(
      "smoke",
      playing && isFree({ left: x - 14, top: y - 26, right: x + 4, bottom: y }) ? 1 : 0,
    );
    if (smokes < 0.02) return;
    for (let i = 0; i < 6; i++) {
      const up = (time / 14 + i / 6) % 1;
      const size = 2 + Math.round(up * 3);
      const thick = 0.5 * smokes * Math.min(1, up * 6) * (1 - up);
      const away = 9 * up * up - 1.5 * Math.sin(up * 7);
      dot(x - size / 2 - away, y - 2 - up * 24, "#55594b", size, 2, thick);
    }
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

  /** And behind the line at the foot. */
  function darkenLine() {
    const shows = follow("line", line ? 1 : 0);
    if (shows < 0.02) return;
    const { column, foot, px } = layout;
    const end = follow("end", line ? line.right : (now.end ?? column.right));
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

  /** Rows that go on below end at a thin edge while a bar is in hand (timber.css). */
  function drawEdge() {
    const { held } = frame;
    const { column, foot, px } = layout;
    const edge = foot.top - (now.opened * FACE) / px;
    const goOn = held && !isSample && taken && taken.bottom > edge - 1;
    const shows = follow("edge", goOn ? 1 : 0);
    if (shows < 0.02) return;
    dot(column.left, edge, kit.colors.line, column.right - column.left, 1, shows);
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
    // It goes when the timber opens before it.
    part = beside ? 1 : 1 - now.opened;
    if (part < 0.02) return;
    glow(warmth, x, y - 1, 14 + (12 + 20 * size) * burns, 0.8, 0.45);
    glow(warmth, x, y - tall * 0.4, 8 + 13 * size, 0.7 * burns);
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
  function drawKeeper(timber, isHome) {
    const { resting, playing, time, sounds } = frame;
    const seat = isSample ? 12 : place.seat;
    const nods = resting || (playing && time % 23 > 21);
    const deck = Math.round(timber - (now.opened * FACE) / layout.px);
    image(nods ? asleep : awake, seat, deck - 15);
    if (sounds.some(({ category }) => category === "purr")) image(cat, seat - 9, deck - 6);
    // Where neither the house nor a fire can be seen, he has a light of his own.
    const needsLight = !isHome && !isSample && loudness("fire") === 0;
    drawWhole("his lantern", needsLight, () => {
      glow(warmth, seat + 19, deck - 4, 14, 0.7);
      image(hisLantern, seat + 16, deck - 8);
    });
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
          ? { left: column.right, right: width, bottom: next.height }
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
        sky: kit.bake(paintSky(next, place)),
        stars: kit.bake(
          paintStars(next, place, (x, y) => x > name.left && x < name.right && y < name.bottom),
        ),
        land: kit.bake(paintLand(next, place)),
        house: kit.bake(paintHouse(place)),
        box: houseBox(cabin, ground, place.shore),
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
      taken = findRows();
      line = findLine();
      words = line ? [...frame.quiet, line] : frame.quiet;
      // On a low screen there is a little air below the bar (bars.css).
      const air = height * px <= 500 ? 8 : 0;
      let { timber } = place;
      if (master) timber = master.bottom - (BAR + air) / px;
      else if (isSample) timber = layout.foot.top + 15;
      open(held?.place === "master" ? 1 : 0);

      drawSky();
      image(still.land, 0, 0);
      if (still.rail) stretch(still.rail, 0, height, 0.4);
      const isHome = isFree({ ...still.box, bottom: place.ground + 4 });
      drawWhole("house", isHome, drawHouse);
      const inHand = follow("in hand", held && !isSample ? 1 : 0);
      // The smaller the screen, the more of it an open bar lights up: the valley makes up for it.
      const more = height * px < 560 ? 0.4 : 0.24;
      if (rows) darken(rows, (resting ? 0.5 : 0.42) + more * inHand, 9);
      darkenLine();
      drawEdge();
      drawRain();
      drawFire(timber);
      part = 1;
      drawKeeper(timber, isHome);
      drawLog();
      if (isSample) image(kit.bake(sampleLayer(layout.width, held.knob.x)), 0, timber - 1);
    },
  };
}

const HIS_LANTERN = ["..t..", ".t.t.", ".sss.", "s.e.s", "sdeds", "sdeds", "s.d.s", "sssss"];

/** The keeper with his head a little lower and his eyes closed. */
const nodding = (rows) => [
  " ".repeat(13),
  ...rows.slice(0, 9).map((row, y) => (y === 6 ? row.replaceAll("hi", "jj") : row)),
  ...rows.slice(10),
];
