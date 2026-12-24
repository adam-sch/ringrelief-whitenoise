import { SOUNDS } from "@/data/sounds";
import { centsToHz, hzToCents, SCALES } from "./scales";

/** The id that stands for the overall volume and balance, beside the sounds' own ids. */
export const MASTER = "master";

/** The id that stands for the gentle drift, whose facets are the parts of its shape. */
export const DRIFT = "drift";

/**
 * What is in hand: one value of one sound, or of the whole mix.
 *
 * @typedef {keyof typeof SCALES} Facet
 * @typedef {{ id: string, facet: Facet }} Held
 *
 * @typedef {object} HeldValue everything the instrument needs to show and set it
 * @property {string} key unique per sound and facet
 * @property {string} title e.g. "Brown noise balance"
 * @property {string} label for screen readers
 * @property {import("./scales").Scale} scale
 * @property {number} max how far it can be set: the scale's end, or the volume limit
 * @property {number} value in the scale's units
 * @property {boolean} on whether the sound is on
 */

/** @param {number} percent @returns {number} without floating-point residue */
const tidy = (percent) => Number(percent.toFixed(6));

/**
 * @param {import("./mixer-state").MixerState} state
 * @param {string} id
 * @param {Facet} facet
 * @returns {number} the setting, in the scale's units
 */
export function readFacet(state, id, facet) {
  if (id === MASTER) {
    return tidy(100 * (facet === "balance" ? state.masterBalance : state.masterVolume));
  }
  if (id === DRIFT) {
    return facet === "seconds" ? state.driftShape.seconds : tidy(100 * state.driftShape[facet]);
  }
  const settings = state.sounds[id];
  switch (facet) {
    case "level":
      return tidy(settings.volume * 100);
    case "frequency":
      return hzToCents(settings.frequency);
    case "shift":
      return settings.shift;
    default: // balance, tone
      return tidy(settings[facet] * 100);
  }
}

/**
 * @param {ReturnType<typeof import("./use-mixer").useMixer>} mixer
 * @param {string} id
 * @param {Facet} facet
 * @param {number} value in the scale's units
 */
export function writeFacet(mixer, id, facet, value) {
  if (id === MASTER) {
    if (facet === "balance") mixer.setMasterBalance(value / 100);
    else mixer.setMasterVolume(value / 100);
    return;
  }
  if (id === DRIFT) {
    mixer.setDriftShape({ [facet]: facet === "seconds" ? value : value / 100 });
    return;
  }
  switch (facet) {
    case "level":
      return mixer.setSoundVolume(id, value / 100);
    case "balance":
      return mixer.setSoundBalance(id, value / 100);
    case "frequency":
      return mixer.setSoundFrequency(id, centsToHz(value));
    case "tone":
      return mixer.setSoundTone(id, value / 100);
    case "shift":
      return mixer.setSoundShift(id, value);
  }
}

/**
 * Whether the sound has this value now: only sounds with a filter that is on have a filter
 * frequency, and only recordings can be shifted.
 *
 * @param {import("./mixer-state").MixerState} state
 * @param {Held} held
 */
export function hasFacet(state, { id, facet }) {
  if (facet === "level" || facet === "balance") return true;
  const settings = state.sounds[id];
  if (!settings) return false;
  if (facet === "frequency") return settings.filter !== "none";
  return facet in settings;
}

/** What the parts of the drift are called. */
export const DRIFT_NAMES = Object.freeze({
  depth: "How far",
  seconds: "How often",
  sides: "Side to side",
});

/** @param {import("@/data/sounds").Sound} sound @param {Facet} facet */
function facetName(sound, facet) {
  if (facet === "frequency") return sound.kind === "tone" ? "pitch" : "filter";
  return facet === "shift" ? "pitch shift" : facet;
}

/**
 * @param {import("./mixer-state").MixerState} state
 * @param {Held} held
 * @param {number | null} volumeCap
 * @returns {HeldValue}
 */
export function describeHeld(state, { id, facet }, volumeCap) {
  const scale = SCALES[facet];
  const value = readFacet(state, id, facet);
  const base = { key: `${id}:${facet}`, scale, max: scale.max, value, on: true };
  if (id === MASTER) {
    if (facet === "balance") return { ...base, title: "Master balance", label: "Master balance" };
    const max = tidy((volumeCap ?? 1) * 100);
    const title = "Master volume";
    return { ...base, title, label: title, max, value: Math.min(value, max) };
  }
  if (id === DRIFT) {
    return { ...base, title: "Gentle drift", label: DRIFT_NAMES[facet], on: state.drift };
  }
  const sound = SOUNDS.find((entry) => entry.id === id);
  const name = facetName(sound, facet);
  return {
    ...base,
    title: facet === "level" ? sound.label : `${sound.label} ${name}`,
    label: `${sound.label} ${name}`,
    on: state.sounds[id].enabled,
  };
}
