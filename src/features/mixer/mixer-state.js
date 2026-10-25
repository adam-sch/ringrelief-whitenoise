import { SOUNDS } from "@/data/sounds";
import { clamp } from "@/lib/audio/params";

export const DEFAULT_MASTER_VOLUME = 0.5;
export const DEFAULT_SOUND_VOLUME = 0.5;

/** 1 kHz: the reference frequency in audiometry, a neutral starting point for matching. */
export const DEFAULT_TONE_FREQUENCY = 1000;

/** Range of the tone's pitch control, in Hz: seven octaves. */
export const TONE_FREQUENCY_RANGE = Object.freeze({ min: 125, max: 16_000 });

/**
 * @typedef {{ enabled: boolean, volume: number, frequency?: number }} SoundSettings
 *
 * @typedef {object} MixerState
 * @property {boolean} playing
 * @property {number} masterVolume 0–1
 * @property {Record<string, SoundSettings>} sounds settings per sound id; kept while a
 *   sound is off so turning it back on restores them
 *
 * @typedef {{ type: "play" }
 *   | { type: "pause" }
 *   | { type: "setMasterVolume", volume: number }
 *   | { type: "toggleSound", id: string }
 *   | { type: "setSoundVolume", id: string, volume: number }
 *   | { type: "setSoundFrequency", id: string, frequency: number }} MixerAction
 */

/**
 * @param {import("@/data/sounds").Sound} sound
 * @returns {SoundSettings}
 */
export function defaultSoundSettings(sound) {
  const settings = { enabled: false, volume: DEFAULT_SOUND_VOLUME };
  return sound.kind === "tone" ? { ...settings, frequency: DEFAULT_TONE_FREQUENCY } : settings;
}

/**
 * @param {readonly import("@/data/sounds").Sound[]} [sounds]
 * @returns {MixerState}
 */
export function createInitialState(sounds = SOUNDS) {
  return {
    playing: false,
    masterVolume: DEFAULT_MASTER_VOLUME,
    sounds: Object.fromEntries(sounds.map((sound) => [sound.id, defaultSoundSettings(sound)])),
  };
}

/**
 * @param {MixerState} state
 * @param {string} id
 * @param {(settings: SoundSettings) => SoundSettings} update
 * @returns {MixerState}
 */
function updateSound(state, id, update) {
  const settings = state.sounds[id];
  if (!settings) {
    throw new Error(`Unknown sound id "${id}"`);
  }
  return { ...state, sounds: { ...state.sounds, [id]: update(settings) } };
}

/**
 * @param {MixerState} state
 * @param {MixerAction} action
 * @returns {MixerState}
 */
export function mixerReducer(state, action) {
  switch (action.type) {
    case "play":
      return { ...state, playing: true };
    case "pause":
      return { ...state, playing: false };
    case "setMasterVolume":
      return { ...state, masterVolume: clamp(action.volume, 0, 1) };
    case "toggleSound":
      return updateSound(state, action.id, (sound) => ({ ...sound, enabled: !sound.enabled }));
    case "setSoundVolume":
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        volume: clamp(action.volume, 0, 1),
      }));
    case "setSoundFrequency":
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        frequency: clamp(action.frequency, TONE_FREQUENCY_RANGE.min, TONE_FREQUENCY_RANGE.max),
      }));
    default:
      throw new Error(`Unknown action type "${action.type}"`);
  }
}
