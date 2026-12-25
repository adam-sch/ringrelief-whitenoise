import { SOUNDS } from "@/data/sounds";
import { centsToHz, hzToCents, SCALES } from "./scales";

/** The id that stands for the overall volume and balance, beside the sounds' own ids. */
export const MASTER = "master";

/** The id that stands for the gentle drift, whose facets are the parts of its shape. */
export const DRIFT = "drift";

/** The id that stands for the sleep timer, which is no part of the mix. */
export const TIMER = "timer";

/**
 * What is in hand: one value of one sound, or of the whole mix.
 *
 * @typedef {keyof typeof SCALES} Facet
 * @typedef {{ id: string, facet: Facet }} Held
 *
 * @typedef {object} HeldValue everything a bar and its scale need to show and set it
 * @property {string} key unique per sound and facet
 * @property {string} name on the bar itself, e.g. "Balance"
 * @property {string} title away from its bar, e.g. "Brown noise balance"
 * @property {string} [part] the end of the title that says which of the sound's values it is
 * @property {string} label for screen readers
 * @property {import("./scales").Scale} scale
 * @property {number} max how far it can be set: the scale's end, or the volume limit
 * @property {number} value in the scale's units
 * @property {boolean} on false for a sound that is off
 * @property {string | null} category of the sound, for its dye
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
  if (facet === "frequency") return sound.kind === "tone" ? "Pitch" : "Filter";
  return { level: "Level", balance: "Balance", tone: "Tone", shift: "Pitch shift" }[facet];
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
  const base = { key: `${id}:${facet}`, scale, max: scale.max, value, on: true, category: null };
  if (id === MASTER) {
    const isBalance = facet === "balance";
    const title = isBalance ? "Master balance" : "Master volume";
    const names = { name: isBalance ? "Balance" : title, title, label: title };
    if (isBalance) return { ...base, ...names };
    const max = tidy((volumeCap ?? 1) * 100);
    return { ...base, ...names, max, value: Math.min(value, max) };
  }
  if (id === DRIFT) {
    const label = DRIFT_NAMES[facet];
    return { ...base, name: label, title: label, label };
  }
  const sound = SOUNDS.find((entry) => entry.id === id);
  const name = facetName(sound, facet);
  const label = `${sound.label} ${name.toLowerCase()}`;
  return {
    ...base,
    name: facet === "level" ? sound.label : name,
    title: facet === "level" ? sound.label : label,
    part: facet === "level" ? undefined : name.toLowerCase(),
    label,
    on: state.sounds[id].enabled,
    category: sound.category,
  };
}

/** @param {number} minutes on the sleep timer @returns {HeldValue} */
export function describeTimer(minutes) {
  const scale = SCALES.timer;
  const names = { name: "Stop after", title: "Sleep timer", label: "Stop after" };
  return {
    key: `${TIMER}:timer`,
    ...names,
    scale,
    max: scale.max,
    value: minutes,
    on: true,
    category: null,
  };
}
