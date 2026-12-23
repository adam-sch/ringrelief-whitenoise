import { SOUNDS } from "@/data/sounds";
import {
  DRIFT_LIMITS,
  FILTER_TYPES,
  FILTER_WIDTHS,
  MAX_SHIFT_SEMITONES,
} from "@/lib/audio/constants";
import { createInitialState, FREQUENCY_RANGE } from "./mixer-state";
import { createSafeStorage, readJson, writeJson } from "./safe-storage";

/** Bump the version if the saved shape changes incompatibly. */
export const STORAGE_KEY = "ringrelief:mixer:v1";

const isVolume = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
const isBalance = (value) => Number.isFinite(value) && value >= -1 && value <= 1;
const isShift = (value) => Number.isInteger(value) && Math.abs(value) <= MAX_SHIFT_SEMITONES;
/** Own keys only: `in` would also accept inherited names such as "toString". */
const isWidth = (value) => typeof value === "string" && Object.hasOwn(FILTER_WIDTHS, value);
const isFrequency = (value) =>
  Number.isFinite(value) && value >= FREQUENCY_RANGE.min && value <= FREQUENCY_RANGE.max;

/**
 * Loads saved settings, falling back to the default for anything missing or invalid,
 * so a stale or hand-edited entry can never break the app. Playback always starts
 * paused: browsers only allow audio to start from a user gesture.
 *
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {import("./mixer-state").MixerState}
 */
export function loadMixerState(storage = createSafeStorage()) {
  return { ...parseMix(readJson(storage, STORAGE_KEY)), playing: false };
}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Whether data from outside the app (a link, a file) looks like a mix at all. `parseMix`
 * accepts anything, so without this check a damaged one would load as silence.
 *
 * @param {unknown} data
 */
export function isMixData(data) {
  return isObject(data) && isObject(data.sounds);
}

/**
 * Turns saved mix data into a complete mix, using the default for anything missing or
 * invalid. Sounds the data doesn't mention are off.
 *
 * @param {unknown} saved
 * @returns {import("./mixer-state").Mix}
 */
export function parseMix(saved) {
  const { playing: _playing, ...state } = createInitialState(SOUNDS);
  if (!saved || typeof saved !== "object") {
    return state;
  }

  if (isVolume(saved.masterVolume)) {
    state.masterVolume = saved.masterVolume;
  }
  if (isBalance(saved.masterBalance)) {
    state.masterBalance = saved.masterBalance;
  }
  if (typeof saved.drift === "boolean") {
    state.drift = saved.drift;
  }
  // Mixes from before the drift could be shaped have none, and keep the original drift.
  state.driftShape = Object.fromEntries(
    Object.entries(DRIFT_LIMITS).map(([part, { min, max }]) => {
      const value = saved.driftShape?.[part];
      const valid = Number.isFinite(value) && value >= min && value <= max;
      return [part, valid ? value : state.driftShape[part]];
    }),
  );
  for (const [id, defaults] of Object.entries(state.sounds)) {
    const sound = saved.sounds?.[id];
    if (!sound) continue;
    state.sounds[id] = {
      ...defaults,
      ...(typeof sound.enabled === "boolean" && { enabled: sound.enabled }),
      ...(isVolume(sound.volume) && { volume: sound.volume }),
      ...(isBalance(sound.balance) && { balance: sound.balance }),
      ...(typeof sound.steady === "boolean" && { steady: sound.steady }),
      ...(isFrequency(sound.frequency) && { frequency: sound.frequency }),
      ...("filter" in defaults && FILTER_TYPES.includes(sound.filter) && { filter: sound.filter }),
      ...("width" in defaults && isWidth(sound.width) && { width: sound.width }),
      ...("tone" in defaults && isBalance(sound.tone) && { tone: sound.tone }),
      ...("shift" in defaults && isShift(sound.shift) && { shift: sound.shift }),
    };
  }
  return state;
}

/**
 * @param {unknown} saved a mix as stored
 * @returns {number} how many sounds it had on that this version doesn't have
 */
export function countMissingSounds(saved) {
  const ids = new Set(SOUNDS.map((sound) => sound.id));
  return Object.entries(saved?.sounds ?? {}).filter(
    ([id, sound]) => sound?.enabled === true && !ids.has(id),
  ).length;
}

/**
 * @param {import("./mixer-state").MixerState} state
 * @returns {import("./mixer-state").Mix}
 */
export function toMix({ masterVolume, masterBalance, drift, driftShape, sounds }) {
  return { masterVolume, masterBalance, drift, driftShape, sounds };
}

/**
 * @param {import("./mixer-state").MixerState} state
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {boolean} false when it could not be saved: storage can be full or blocked
 *   (e.g. some private modes)
 */
export function saveMixerState(state, storage = createSafeStorage()) {
  return writeJson(storage, STORAGE_KEY, toMix(state));
}
