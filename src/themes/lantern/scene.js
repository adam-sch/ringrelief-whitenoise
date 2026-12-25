import { approach, clamp, ease, mix } from "../kit/math";
import { createLife, STEPS } from "./life";
import { beamReach, shade } from "./light";
import { Stage } from "./matter";
import { paintValley, survey } from "./valley";

/** From one bar to another the light takes this long, s. */
const TRAVEL = 0.65;
/** How strong the light is. */
const AWAKE = 1;
const IN_HAND = 1.12;
const RESTING = 0.62;
const PAUSED = 0.55;
/** From the last words of the rows to the end of the rows, CSS px: a bar and some room. */
const ROOM_BELOW = 52;
/** How far on its way to the needle the light has turned when it reaches the ground. */
const TURNED = 0.42;

/**
 * Night in the keeper's valley. The knob in hand is a lantern; one quiet body of light falls
 * from it through the air to the fine scale, touches what it passes, and the keeper walks to
 * where it comes down.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  let layout;
  let land;
  let stage;
  let life;
  let picture;
  let out;
  /** Marks for the lines that have to be drawn again. */
  let lines;
  /** For every line and every column, how much there are words: 0 to 1. */
  let calm;
  let calmGoal;
  let words;

  /** What follows slowly. */
  const light = { strength: 0, lamp: 0, spread: 1, toX: null, seated: 0 };
  /** Where the light started when the thing in hand was changed, and where it starts now. */
  let from = null;
  let at = null;
  let key = null;
  let before = null;
  let lastTick = null;
  let lastFires = [];

  /** The lantern, on its way from one bar to the next. */
  function findLantern({ held, still }) {
    const top = layout.foot.top;
    const goal = {
      x: held.knob.x,
      y: held.place === "master" ? held.knob.y : clamp(held.knob.y, 0, top - 2),
      rises: held.place === "master",
      seen: held.on ? held.seen : 0,
    };
    if (held.key !== key) {
      from = key === null ? null : at;
      key = held.key;
    }
    const share = still ? 1 : clamp(held.since / TRAVEL, 0, 1);
    if (share >= 1) from = null;
    if (!from) return { ...goal, dim: 1, lamp: 1 };
    const way = ease(share);
    const lamp = 1 - 0.85 * Math.sin(Math.PI * share);
    if (from.rises === goal.rises && from.seen > 0.5 && goal.seen > 0.5) {
      return { ...goal, x: mix(from.x, goal.x, way), y: mix(from.y, goal.y, way), dim: 1, lamp };
    }
    // Past the scale, or from where nothing can be seen: it goes out softly and comes up there.
    return { ...(share < 0.5 ? from : goal), dim: Math.abs(2 * way - 1), lamp };
  }

  /** @returns {import("./light").Beam} */
  function findBeam(frame) {
    const { held, covered, playing, resting, dragging, still, step } = frame;
    const near = (name, goal, pace) => {
      const next = approach(light[name] ?? goal, goal, step, pace);
      // It arrives, so that lines in which nothing moves need not be drawn again.
      light[name] = still || Math.abs(next - goal) < 0.004 ? goal : next;
    };
    // Below an open sheet the knob is hidden, but the scale at the foot stays, and so does its light.
    const isLit = held ? held.on : covered;
    const awake = resting ? RESTING : dragging ? IN_HAND : AWAKE;
    const goal = isLit ? (playing ? awake : PAUSED) : 0;
    near("strength", goal, 0.2);
    near("spread", dragging ? 1.14 : 1, 0.2);
    near("seated", playing ? 0 : 1, 0.16);

    const middle = (layout.column.left + layout.column.right) / 2;
    if (!held) key = null;
    // With nothing in hand it goes out where it was, and leaves no trace in a still picture.
    const nowhere = { x: middle, y: layout.foot.top - 60, rises: false, seen: 0 };
    const last = (!still && at) || nowhere;
    const lantern = held ? findLantern(frame) : { ...last, dim: 1, lamp: 1 };
    at = lantern;
    near("lamp", lantern.seen, 0.1);
    const lastX = still ? middle : (light.toX ?? middle);
    near("toX", held ? (held.needle ?? held.knob).x : lastX, 0.18);

    const toY = layout.scale.top + 1;
    const share = clamp((land.walk - lantern.y) / (toY - lantern.y), 0.2, 0.92);
    return {
      fromX: lantern.x,
      fromY: lantern.y,
      toX: light.toX,
      toY,
      bend: lantern.rises ? 1.6 : clamp(Math.log(TURNED) / Math.log(share), 1.3, 4.5),
      strength: light.strength * lantern.dim,
      lamp: light.lamp * lantern.lamp,
      spread: light.spread,
    };
  }

  /** Where words are now. The foot has them always. */
  function findCalm({ rows, sheet, sounds, quiet, still, step }) {
    const cover = (top, bottom, soft = 9) => {
      const first = Math.max(0, Math.floor(top - soft));
      const last = Math.min(layout.height - 1, Math.ceil(bottom + soft));
      for (let y = first; y <= last; y++) {
        const edge = Math.min((y - top + soft) / soft, (bottom + soft - y) / soft);
        calmGoal[y] = Math.max(calmGoal[y], ease(clamp(edge, 0, 1)));
      }
    };
    calmGoal.fill(0);
    cover(layout.foot.top + 11, layout.height + 22, 22);
    if (rows) {
      // Below the last words there is still their bar, and some room.
      const isWhole = rows.bottom < layout.foot.top - 1;
      cover(rows.top, rows.bottom - (isWhole ? ROOM_BELOW / layout.px : 0));
    }
    if (!rows && !sounds.length) {
      // Two lines say that no sound is on.
      cover(layout.rowsTop + layout.height * 0.13, layout.rowsTop + layout.height * 0.13 + 42);
    }
    if (sheet) cover(sheet.top, sheet.bottom);
    for (const box of quiet) cover(box.top, box.bottom);
    for (let y = 0; y < calm.length; y++) {
      const next = still ? calmGoal[y] : approach(calm[y], calmGoal[y], step, 0.1);
      if (Math.abs(next - calm[y]) > 0.002 || (next === calmGoal[y] && next !== calm[y])) {
        calm[y] = next;
        lines[y] = 1;
      }
    }
  }

  /** @param {import("./light").Beam} beam */
  function markBeam(beam, drift) {
    const now = JSON.stringify([beam, drift]);
    if (before && now === before.key) return;
    for (const some of [before?.beam, beam]) {
      if (!some || some.strength < 0.002) continue;
      const [top, bottom] = beamReach(some);
      lines.fill(1, Math.max(0, Math.floor(top)), Math.max(0, Math.ceil(bottom)));
    }
    before = { key: now, beam };
  }

  return {
    layout(next) {
      layout = next;
      land = survey(layout);
      stage = new Stage(paintValley(land, layout));
      life = createLife(land);
      const { width, height, column, shape } = layout;
      picture = kit.surface(1, 1).g.createImageData(width, height);
      out = new Uint32Array(picture.data.buffer);
      lines = new Uint8Array(height).fill(1);
      calm = new Float32Array(height);
      calmGoal = new Float32Array(height);
      words = Float32Array.from({ length: width }, (_, x) =>
        shape === "wide"
          ? ease(clamp((x - column.left + 24) / 24, 0, 1)) *
            ease(clamp((column.right + 24 - x) / 24, 0, 1))
          : 1,
      );
      from = at = key = before = lastTick = null;
      lastFires = [];
      light.toX = null;
    },

    draw(g, frame) {
      const tick = Math.floor(frame.time * STEPS + 0.01);
      const steps = lastTick === null ? 0 : clamp(tick - lastTick, 0, 4);
      lastTick = tick;
      if (frame.still) lines.fill(1);
      const beam = findBeam(frame);
      findCalm(frame);

      const mixNow = {};
      for (const { category, level } of frame.sounds) {
        mixNow[category] = Math.max(mixNow[category] ?? 0, Math.sqrt(clamp(level, 0, 1)));
      }
      stage.clear(lines);
      const fires = life.draw(
        stage,
        {
          t: tick,
          steps,
          still: frame.still,
          playing: frame.playing,
          seated: light.seated,
          beam,
          mix: mixNow,
          open: frame.rows ? frame.rows.bottom - 24 / layout.px : layout.rowsTop,
        },
        layout,
      );
      for (const { y, r } of [...lastFires, ...fires]) {
        lines.fill(1, Math.max(0, Math.floor(y - r * 3)), Math.max(0, Math.ceil(y + r * 3)));
      }
      lastFires = fires;
      const drift = tick >> 2;
      markBeam(beam, drift);
      for (let y = 0; y < lines.length; y++) lines[y] |= stage.used[y];

      shade(out, stage, lines, {
        beam,
        fires,
        calm,
        words,
        drift,
        columnWidth: layout.column.right - layout.column.left,
        px: layout.px,
      });
      lines.fill(0);
      g.putImageData(picture, 0, 0);
    },
  };
}
