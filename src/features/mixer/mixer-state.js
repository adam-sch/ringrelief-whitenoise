import { SOUNDS } from "@/data/sounds";
import {
  DRIFT_LIMITS,
  DRIFT_SHAPE,
  FILTER_TYPES,
  FILTER_WIDTHS,
  MAX_SHIFT_SEMITONES,
} from "@/lib/audio/constants";
import { clamp } from "@/lib/audio/params";

export const DEFAULT_MASTER_VOLUME = 0.5;
export const DEFAULT_SOUND_VOLUME = 0.5;

/**
 * A pure tone starts lower: at the same volume setting it is about 11 dB hotter than the
 * noises and recordings, and 0.33 is about 11 dB below 0.5 on the volume curve. Only a
 * starting point: a tone that already has a stored volume keeps it.
 */
export const DEFAULT_TONE_VOLUME = 0.33;

/** −1 (left only) to 1 (right only); 0 is centred. */
export const DEFAULT_BALANCE = 0;

/** 1 kHz: the reference frequency in audiometry, a neutral starting point for matching. */
export const DEFAULT_FREQUENCY = 1000;

/** Range of the pitch controls (tone frequency, filter frequency), in Hz: seven octaves. */
export const FREQUENCY_RANGE = Object.freeze({ min: 125, max: 16_000 });

/**
 * @typedef {object} SoundSettings
 * @property {boolean} enabled
 * @property {number} volume 0–1
 * @property {number} balance −1 (left) to 1 (right)
 * @property {number} frequency Hz: the tone's pitch, or the filter's frequency
 * @property {boolean} steady left out of gentle drift
 * @property {import("@/lib/audio/sources/types").FilterType} [filter] every sound except the tone
 * @property {import("@/lib/audio/sources/types").FilterWidth} [width] filter width; every sound except the tone
 * @property {number} [tone] −1 (darker) to 1 (brighter); every sound except the tone
 * @property {number} [shift] semitones, −12 to 12; recordings only
 *
 * @typedef {object} MixerState
 * @property {boolean} playing
 * @property {number} masterVolume 0–1
 * @property {number} masterBalance −1 (left) to 1 (right)
 * @property {boolean} drift gentle drift: each sound's level wanders a little
 * @property {import("@/lib/audio/drift").DriftShape} driftShape how it wanders
 * @property {Record<string, SoundSettings>} sounds settings per sound id; kept while a
 *   sound is off so turning it back on restores them
 *
 * @typedef {{ type: "play" }
 *   | { type: "pause" }
 *   | { type: "setMasterVolume", volume: number }
 *   | { type: "setMasterBalance", balance: number }
 *   | { type: "startWith", id: string, volume: number }
 *   | { type: "toggleSound", id: string }
 *   | { type: "setSoundVolume", id: string, volume: number }
 *   | { type: "setSoundBalance", id: string, balance: number }
 *   | { type: "setSoundFrequency", id: string, frequency: number }
 *   | { type: "setSoundFilter", id: string, filter: import("@/lib/audio/sources/types").FilterType }
 *   | { type: "setSoundWidth", id: string, width: import("@/lib/audio/sources/types").FilterWidth }
 *   | { type: "setSoundTone", id: string, tone: number }
 *   | { type: "setSoundShift", id: string, shift: number }
 *   | { type: "setDrift", drift: boolean }
 *   | { type: "setDriftShape", shape: Partial<import("@/lib/audio/drift").DriftShape> }
 *   | { type: "setSoundSteady", id: string, steady: boolean }
 *   | { type: "notchOthersAt", frequency: number }
 *   | { type: "loadMix", mix: Mix }} MixerAction
 *
 * @typedef {Omit<MixerState, "playing">} Mix the saved part of the state: everything
 *   but whether it is playing
 */

/**
 * @param {import("@/data/sounds").Sound} sound
 * @returns {SoundSettings}
 */
export function defaultSoundSettings(sound) {
  const settings = {
    enabled: false,
    volume: DEFAULT_SOUND_VOLUME,
    balance: DEFAULT_BALANCE,
    frequency: DEFAULT_FREQUENCY,
    steady: false,
  };
  switch (sound.kind) {
    case "tone":
      return { ...settings, volume: DEFAULT_TONE_VOLUME };
    case "recording":
      return { ...settings, filter: "none", width: "medium", tone: 0, shift: 0 };
    default:
      return { ...settings, filter: "none", width: "medium", tone: 0 };
  }
}

/**
 * @param {readonly import("@/data/sounds").Sound[]} [sounds]
 * @returns {MixerState}
 */
export function createInitialState(sounds = SOUNDS) {
  return {
    playing: false,
    masterVolume: DEFAULT_MASTER_VOLUME,
    masterBalance: DEFAULT_BALANCE,
    drift: false,
    driftShape: DRIFT_SHAPE,
    sounds: Object.fromEntries(sounds.map((sound) => [sound.id, defaultSoundSettings(sound)])),
  };
}

/**
 * @param {import("@/lib/audio/drift").DriftShape} shape
 * @returns {import("@/lib/audio/drift").DriftShape}
 */
function clampDriftShape({ depth, seconds, sides }) {
  const within = (value, { min, max }) => clamp(value, min, max);
  return {
    depth: within(depth, DRIFT_LIMITS.depth),
    seconds: within(seconds, DRIFT_LIMITS.seconds),
    sides: within(sides, DRIFT_LIMITS.sides),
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
    case "setMasterBalance":
      return { ...state, masterBalance: clamp(action.balance, -1, 1) };
    // The volume is only used while this sound and the master volume are both at their
    // defaults: with the master turned up, it would be a sudden jump.
    case "startWith": {
      const untouched = state.masterVolume === DEFAULT_MASTER_VOLUME;
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        enabled: true,
        volume: untouched && sound.volume === DEFAULT_SOUND_VOLUME ? action.volume : sound.volume,
      }));
    }
    case "toggleSound":
      return updateSound(state, action.id, (sound) => ({ ...sound, enabled: !sound.enabled }));
    case "setSoundVolume":
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        volume: clamp(action.volume, 0, 1),
      }));
    case "setSoundBalance":
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        balance: clamp(action.balance, -1, 1),
      }));
    case "setSoundFrequency":
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        frequency: clamp(action.frequency, FREQUENCY_RANGE.min, FREQUENCY_RANGE.max),
      }));
    case "setSoundFilter":
      if (!FILTER_TYPES.includes(action.filter)) {
        throw new Error(`Unknown filter type "${action.filter}"`);
      }
      return updateSound(state, action.id, (sound) => {
        if (!("filter" in sound)) {
          throw new Error(`Sound "${action.id}" has no filter`);
        }
        return { ...sound, filter: action.filter };
      });
    case "setSoundWidth":
      if (!Object.hasOwn(FILTER_WIDTHS, action.width)) {
        throw new Error(`Unknown filter width "${action.width}"`);
      }
      return updateSound(state, action.id, (sound) => {
        if (!("width" in sound)) {
          throw new Error(`Sound "${action.id}" has no filter`);
        }
        return { ...sound, width: action.width };
      });
    case "setSoundTone":
      return updateSound(state, action.id, (sound) => {
        if (!("tone" in sound)) {
          throw new Error(`Sound "${action.id}" has no tone control`);
        }
        return { ...sound, tone: clamp(action.tone, -1, 1) };
      });
    case "setSoundShift":
      return updateSound(state, action.id, (sound) => {
        if (!("shift" in sound)) {
          throw new Error(`Sound "${action.id}" can't be pitch-shifted`);
        }
        return {
          ...sound,
          shift: clamp(Math.round(action.shift), -MAX_SHIFT_SEMITONES, MAX_SHIFT_SEMITONES),
        };
      });
    case "setDrift":
      return { ...state, drift: Boolean(action.drift) };
    case "setDriftShape":
      return { ...state, driftShape: clampDriftShape({ ...state.driftShape, ...action.shape }) };
    case "setSoundSteady":
      return updateSound(state, action.id, (sound) => ({
        ...sound,
        steady: Boolean(action.steady),
      }));
    case "notchOthersAt": {
      // Every sound that is on and has a filter gets a notch at this frequency; the tone
      // (the sound used to find it) is left as it is.
      const frequency = clamp(action.frequency, FREQUENCY_RANGE.min, FREQUENCY_RANGE.max);
      const sounds = Object.fromEntries(
        Object.entries(state.sounds).map(([id, sound]) => [
          id,
          sound.enabled && "filter" in sound ? { ...sound, filter: "notch", frequency } : sound,
        ]),
      );
      return { ...state, sounds };
    }
    case "loadMix":
      // How loud it plays and which ear it favours belong to the listener and the device,
      // not to the mix, so a mix can't suddenly play louder than what was set.
      return {
        ...action.mix,
        playing: state.playing,
        masterVolume: state.masterVolume,
        masterBalance: state.masterBalance,
      };
    default:
      throw new Error(`Unknown action type "${action.type}"`);
  }
}
