import { DRIFT_LIMITS, MAX_SHIFT_SEMITONES } from "@/lib/audio/constants";
import { clamp } from "@/lib/audio/params";
import {
  describeBalance,
  describeDepth,
  describeMinutes,
  describeShift,
  describeTone,
  roundToStep,
  shortDuration,
} from "./describe";
import { FREQUENCY_RANGE } from "./mixer-state";

/**
 * The kinds of value the bars can set, in units that are even to the ear or the eye:
 * percent, cents above the lowest pitch, semitones, minutes. A drag, the fine scale and the
 * keyboard all work in these units; `facets.js` turns them into settings.
 *
 * @typedef {object} Tick a mark on the fine scale
 * @property {number} at in the scale's units
 * @property {0 | 1 | 2} size
 * @property {string} label empty for an unlabelled mark
 *
 * @typedef {object} Scale
 * @property {number} min
 * @property {number} max
 * @property {number} px finger travel for one unit on the fine scale
 * @property {number} step the smallest step, which a drag ends on; Shift + arrow keys
 * @property {number} key arrow keys
 * @property {number} page Page Up and Page Down
 * @property {number} [rest] where the value has no effect; offered as a way back
 * @property {string} [restName] what the button for that says
 * @property {(value: number) => string} text the value in words
 * @property {(from: number, to: number, look?: Look) => Tick[]} ticks the marks in a stretch of
 *   the scale
 * @property {Tick[]} whole the few marks of the whole range, for when all of it is in view
 *
 * @typedef {object} Look how the scale is looked at
 * @property {number} at the value at the needle; round numbers of Hz are chosen for it
 * @property {number} px how far apart units are drawn; less than the scale's own `px` from afar
 */

/** Cents between the lowest and the highest pitch. */
export const PITCH_CENTS = 1200 * Math.log2(FREQUENCY_RANGE.max / FREQUENCY_RANGE.min);

/** @param {number} cents above the lowest pitch @returns {number} Hz */
export const centsToHz = (cents) => FREQUENCY_RANGE.min * 2 ** (cents / 1200);

/** @param {number} hz @returns {number} cents above the lowest pitch */
export const hzToCents = (hz) => 1200 * Math.log2(hz / FREQUENCY_RANGE.min);

/** Marks closer together than this can't be told apart, and are left out, px. */
const APART_PX = 4;

/**
 * Evenly spaced marks.
 *
 * @param {{ min: number, max: number, minor: number, mid: number, major: number, label: (at: number) => string }} options
 *   `mid` and `major` count minor marks
 * @returns {Scale["ticks"]}
 */
function evenTicks({ min, max, minor, mid, major, label }) {
  return (from, to, { px } = { at: from, px: Infinity }) => {
    const ticks = [];
    const last = Math.min(to, max) + 1e-6;
    const by = [1, mid].find((marks) => marks * minor * px >= APART_PX) ?? major;
    const first = Math.ceil(Math.max(from, min) / minor / by - 1e-6) * by;
    for (let i = first; i * minor <= last; i += by) {
      const isMajor = i % major === 0;
      ticks.push({
        at: i * minor,
        size: isMajor ? 2 : i % mid === 0 ? 1 : 0,
        label: isMajor ? label(i * minor) : "",
      });
    }
    return ticks;
  };
}

/**
 * The marks of a whole range: names for some of them, plain marks between those.
 *
 * @param {[at: number, label: string][]} named
 * @param {number} [step] between marks; 0 for none between the named ones
 * @returns {Tick[]}
 */
function wholeTicks(named, step = 0) {
  const ticks = named.map(([at, label]) => ({ at, size: /** @type {const} */ (2), label }));
  const last = named.at(-1)[0];
  for (let at = named[0][0]; step > 0 && at < last; at += step) {
    if (!named.some(([taken]) => taken === at)) ticks.push({ at, size: 1, label: "" });
  }
  return ticks;
}

/** @param {number} value @returns {string} to a tenth, without a trailing zero */
const trim = (value) => value.toFixed(1).replace(".0", "");

/** Marks at round numbers of Hz, although the scale itself is in cents. */
function pitchTicks(from, to, { at, px } = { at: (from + to) / 2, px: SCALES.frequency.px }) {
  // Which numbers are round enough follows from the full size, so they stay the same while
  // the scale is still on its way there; the marks between them come last.
  const full = SCALES.frequency.px;
  const { major, parts: all } = pitchMarks((full * 1200) / Math.LN2 / centsToHz(at));
  const parts = px > full / 2 ? all : 1;
  const minor = major / parts;
  const lowest = centsToHz(Math.max(from, 0));
  const highest = centsToHz(Math.min(to, PITCH_CENTS));
  const ticks = [];
  for (let i = Math.ceil(lowest / minor - 1e-6); i * minor <= highest + 1e-6; i++) {
    const isMajor = i % parts === 0;
    ticks.push({
      at: hzToCents(i * minor),
      size: isMajor ? 2 : parts % 2 === 0 && i % (parts / 2) === 0 ? 1 : 0,
      label: isMajor ? String(Number((i * minor).toFixed(1))) : "",
    });
  }
  return ticks;
}

/** Labels need this much room, and marks this much, px. */
const LABEL_PX = 62;
const MARK_PX = 6;

/**
 * @param {number} pxPerHz
 * @returns {{ major: number, parts: number }} Hz between labels, and marks per label
 */
function pitchMarks(pxPerHz) {
  for (let power = 0.1; ; power *= 10) {
    for (const digit of [1, 2, 5]) {
      const major = digit * power;
      if (major * pxPerHz < LABEL_PX) continue;
      const options = digit === 2 ? [20, 10, 4] : [10, 5];
      return { major, parts: options.find((n) => (major * pxPerHz) / n >= MARK_PX) ?? 1 };
    }
  }
}

/** @param {number} at percent @returns {string} e.g. "L 20", "Center" */
const sideLabel = (at) =>
  Math.abs(at) < 0.1 ? "Center" : `${at < 0 ? "L" : "R"} ${Math.abs(Math.round(at))}`;

/** @param {number} at @returns {string} e.g. "+3", "−1", "0" */
const signed = (at) => (at === 0 ? "0" : `${at > 0 ? "+" : "−"}${Math.abs(at)}`);

const LEVEL = { min: 0, max: 100 };
const SIDES = { min: -100, max: 100 };
const SHIFT = { min: -MAX_SHIFT_SEMITONES, max: MAX_SHIFT_SEMITONES };
/** Minutes; all the way down is off. */
const TIMER = { min: 0, max: 720 };
const DEPTH = { min: 100 * DRIFT_LIMITS.depth.min, max: 100 * DRIFT_LIMITS.depth.max };
const SWAY = { min: 100 * DRIFT_LIMITS.sides.min, max: 100 * DRIFT_LIMITS.sides.max };

/**
 * @typedef {"level" | "balance" | "frequency" | "tone" | "shift" | "timer" | "depth" | "seconds" | "sides"} ScaleName
 * @type {Readonly<Record<ScaleName, Scale>>}
 */
export const SCALES = Object.freeze({
  level: {
    ...LEVEL,
    px: 80,
    step: 0.1,
    key: 1,
    page: 10,
    text: (value) => `${value.toFixed(1)}%`,
    ticks: evenTicks({
      ...LEVEL,
      minor: 0.1,
      mid: 5,
      major: 10,
      label: (at) => `${Math.round(at)}%`,
    }),
    whole: wholeTicks(
      [0, 20, 40, 60, 80, 100].map((at) => [at, `${at}%`]),
      10,
    ),
  },
  balance: {
    ...SIDES,
    px: 16,
    step: 0.5,
    key: 1,
    page: 10,
    rest: 0,
    restName: "Center",
    text: (value) => describeBalance(roundToStep(value, 0.1)),
    ticks: evenTicks({
      ...SIDES,
      minor: 0.5,
      mid: 5,
      major: 10,
      label: sideLabel,
    }),
    whole: wholeTicks(
      [-100, -50, 0, 50, 100].map((at) => [at, sideLabel(at)]),
      25,
    ),
  },
  frequency: {
    min: 0,
    max: PITCH_CENTS,
    px: 2.4,
    step: 1,
    key: 10,
    page: 100,
    text: (value) => {
      const hz = centsToHz(value);
      return `${hz < 1000 ? trim(hz) : Math.round(hz)} Hz`;
    },
    ticks: pitchTicks,
    whole: wholeTicks(
      [125, 250, 500, 1000, 2000, 4000, 8000, 16_000].map((hz) => [
        hzToCents(hz),
        hz < 1000 ? String(hz) : `${hz / 1000}k`,
      ]),
    ),
  },
  tone: {
    ...SIDES,
    px: 16,
    step: 1,
    key: 1,
    page: 10,
    rest: 0,
    restName: "Neutral",
    text: (value) => describeTone(Math.round(value)),
    ticks: evenTicks({
      ...SIDES,
      minor: 1,
      mid: 5,
      major: 5,
      label: (at) => (at === 0 ? "Neutral" : signed(at)),
    }),
    whole: wholeTicks(
      [-100, -50, 0, 50, 100].map((at) => [at, at === 0 ? "Neutral" : signed(at)]),
      25,
    ),
  },
  shift: {
    ...SHIFT,
    px: 60,
    step: 1,
    key: 1,
    page: 3,
    rest: 0,
    restName: "Original",
    text: (value) => describeShift(Math.round(value)),
    ticks: evenTicks({
      ...SHIFT,
      minor: 0.25,
      mid: 2,
      major: 4,
      label: signed,
    }),
    whole: wholeTicks(
      [-12, -8, -4, 0, 4, 8, 12].map((at) => [at, signed(at)]),
      1,
    ),
  },
  timer: {
    ...TIMER,
    px: 8,
    step: 1,
    key: 5,
    page: 30,
    text: describeMinutes,
    ticks: evenTicks({
      ...TIMER,
      minor: 1,
      mid: 5,
      major: 10,
      label: (at) => (at === 0 ? "Off" : shortDuration(at)),
    }),
    whole: wholeTicks(
      [0, 2, 4, 6, 8, 10, 12].map((hours) => [
        hours * 60,
        hours === 0 ? "Off" : shortDuration(hours * 60),
      ]),
      60,
    ),
  },
  // The three parts of the gentle drift: how far (percent of the original), how often, and
  // from side to side.
  depth: {
    ...DEPTH,
    px: 3.2,
    step: 2.5, // a tenth of a dB
    key: 5,
    page: 25,
    text: (value) => describeDepth(value / 100),
    ticks: evenTicks({
      ...DEPTH,
      minor: 2.5,
      mid: 5,
      major: 10,
      label: (at) => `−${at / 25} dB`,
    }),
    whole: wholeTicks(
      [25, 75, 125, 175, 225, 250].map((at) => [at, at === 225 ? "" : `−${at / 25} dB`]),
      25,
    ),
  },
  seconds: {
    ...DRIFT_LIMITS.seconds,
    px: 16,
    step: 1,
    key: 1,
    page: 10,
    text: (value) => `Every ${Math.round(value)} s`,
    ticks: evenTicks({
      ...DRIFT_LIMITS.seconds,
      minor: 1,
      mid: 5,
      major: 5,
      label: (at) => `${at} s`,
    }),
    whole: wholeTicks(
      [4, 10, 20, 30, 40, 50, 60].map((at) => [at, `${at} s`]),
      0,
    ),
  },
  sides: {
    ...SWAY,
    px: 16,
    step: 1,
    key: 5,
    page: 10,
    text: (value) => (Math.round(value) === 0 ? "Off" : `Up to ${Math.round(value)}%`),
    ticks: evenTicks({ ...SWAY, minor: 1, mid: 5, major: 5, label: (at) => `${at}%` }),
    whole: wholeTicks(
      [0, 20, 40, 60, 80, 100].map((at) => [at, `${at}%`]),
      10,
    ),
  },
});

/**
 * The step a drag ends on. Pitch steps are counted from where the drag began, so moving
 * away and back gives exactly the pitch from before.
 *
 * @param {Scale} scale
 * @param {number} value
 * @param {number} from the value before the drag
 * @returns {number}
 */
export function snapToScale(scale, value, from) {
  const base = scale === SCALES.frequency ? from : 0;
  const snapped = base + Math.round((value - base) / scale.step) * scale.step;
  return clamp(Number(snapped.toFixed(6)), scale.min, scale.max);
}
