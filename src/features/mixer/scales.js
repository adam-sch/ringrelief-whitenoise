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
 * The kinds of value the instrument can set, in units that are even to the ear or the eye:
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
 * @property {(from: number, to: number) => Tick[]} ticks the marks in a stretch of the scale
 */

/** Cents between the lowest and the highest pitch. */
export const PITCH_CENTS = 1200 * Math.log2(FREQUENCY_RANGE.max / FREQUENCY_RANGE.min);

/** @param {number} cents above the lowest pitch @returns {number} Hz */
export const centsToHz = (cents) => FREQUENCY_RANGE.min * 2 ** (cents / 1200);

/** @param {number} hz @returns {number} cents above the lowest pitch */
export const hzToCents = (hz) => 1200 * Math.log2(hz / FREQUENCY_RANGE.min);

/**
 * Evenly spaced marks.
 *
 * @param {{ min: number, max: number, minor: number, mid: number, major: number, label: (at: number) => string }} options
 *   `mid` and `major` count minor marks
 * @returns {Scale["ticks"]}
 */
function evenTicks({ min, max, minor, mid, major, label }) {
  return (from, to) => {
    const ticks = [];
    const last = Math.min(to, max) + 1e-6;
    for (let i = Math.ceil(Math.max(from, min) / minor - 1e-6); i * minor <= last; i++) {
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

/** @param {number} value @returns {string} to a tenth, without a trailing zero */
const trim = (value) => value.toFixed(1).replace(".0", "");

/** Marks at round numbers of Hz, although the scale itself is in cents. */
function pitchTicks(from, to) {
  const px = SCALES.frequency.px;
  const pxPerHz = (px * 1200) / Math.LN2 / centsToHz((from + to) / 2);
  const { major, parts } = pitchMarks(pxPerHz);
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
      label: (at) =>
        Math.abs(at) < 0.1 ? "Center" : `${at < 0 ? "L" : "R"} ${Math.abs(Math.round(at))}`,
    }),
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
      label: (at) => (at === 0 ? "Neutral" : `${at > 0 ? "+" : "−"}${Math.abs(at)}`),
    }),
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
      label: (at) => (at === 0 ? "0" : `${at > 0 ? "+" : "−"}${Math.abs(at)}`),
    }),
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
  },
  sides: {
    ...SWAY,
    px: 16,
    step: 1,
    key: 5,
    page: 10,
    text: (value) => (Math.round(value) === 0 ? "Off" : `Up to ${Math.round(value)}%`),
    ticks: evenTicks({ ...SWAY, minor: 1, mid: 5, major: 5, label: (at) => `${at}%` }),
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
