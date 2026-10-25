import { SOUNDS } from "@/data/sounds";
import { createInitialState, TONE_FREQUENCY_RANGE } from "./mixer-state";

/** Bump the version if the saved shape changes incompatibly. */
export const STORAGE_KEY = "ringrelief:mixer:v1";

const isVolume = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
const isToneFrequency = (value) =>
  Number.isFinite(value) && value >= TONE_FREQUENCY_RANGE.min && value <= TONE_FREQUENCY_RANGE.max;

/**
 * Loads saved settings, falling back to the default for anything missing or invalid,
 * so a stale or hand-edited entry can never break the app. Playback always starts
 * paused: browsers only allow audio to start from a user gesture.
 *
 * @param {Storage} [storage]
 * @returns {import("./mixer-state").MixerState}
 */
export function loadMixerState(storage = globalThis.localStorage) {
  const state = createInitialState(SOUNDS);
  let saved;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY));
  } catch {
    return state;
  }
  if (!saved || typeof saved !== "object") {
    return state;
  }

  if (isVolume(saved.masterVolume)) {
    state.masterVolume = saved.masterVolume;
  }
  for (const [id, defaults] of Object.entries(state.sounds)) {
    const sound = saved.sounds?.[id];
    if (!sound) continue;
    state.sounds[id] = {
      ...defaults,
      ...(typeof sound.enabled === "boolean" && { enabled: sound.enabled }),
      ...(isVolume(sound.volume) && { volume: sound.volume }),
      ...("frequency" in defaults &&
        isToneFrequency(sound.frequency) && { frequency: sound.frequency }),
    };
  }
  return state;
}

/**
 * @param {import("./mixer-state").MixerState} state
 * @param {Storage} [storage]
 */
export function saveMixerState({ masterVolume, sounds }, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ masterVolume, sounds }));
  } catch {
    // Storage can be full or blocked (e.g. some private modes). Saving is a
    // convenience, so the mixer keeps working without it.
  }
}
