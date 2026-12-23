import { SOUNDS } from "@/data/sounds";
import { FILTER_TYPES, FILTER_WIDTHS, MAX_SHIFT_SEMITONES } from "@/lib/audio/constants";
import { createInitialState, FREQUENCY_RANGE } from "./mixer-state";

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
 * @param {Storage} [storage]
 * @returns {import("./mixer-state").MixerState}
 */
export function loadMixerState(storage = globalThis.localStorage) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY));
  } catch {
    saved = null;
  }
  return { ...parseMix(saved), playing: false };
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
  for (const [id, defaults] of Object.entries(state.sounds)) {
    const sound = saved.sounds?.[id];
    if (!sound) continue;
    state.sounds[id] = {
      ...defaults,
      ...(typeof sound.enabled === "boolean" && { enabled: sound.enabled }),
      ...(isVolume(sound.volume) && { volume: sound.volume }),
      ...(isBalance(sound.balance) && { balance: sound.balance }),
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
 * @param {import("./mixer-state").MixerState} state
 * @returns {import("./mixer-state").Mix}
 */
export function toMix({ masterVolume, masterBalance, drift, sounds }) {
  return { masterVolume, masterBalance, drift, sounds };
}

/**
 * @param {import("./mixer-state").MixerState} state
 * @param {Storage} [storage]
 */
export function saveMixerState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(toMix(state)));
  } catch {
    // Storage can be full or blocked (e.g. some private modes). Saving is a
    // convenience, so the mixer keeps working without it.
  }
}
