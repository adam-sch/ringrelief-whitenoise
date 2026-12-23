import { FREQUENCY_RANGE } from "./mixer-state";

/** Answers asked for; each halves the remaining range in octaves. */
export const PITCH_FINDER_STEPS = 8;

/**
 * A guided search for the pitch of a ringing: play a tone, ask "higher or lower?", and
 * halve the remaining range each time. The range is split in octaves (geometrically),
 * because that is how pitch is heard: 125 Hz to 16 kHz is 7 octaves, and 8 answers
 * narrow it to under a tenth of an octave. The fine-tune buttons do the rest.
 *
 * @typedef {object} PitchSearch
 * @property {number} low Hz
 * @property {number} high Hz
 * @property {number} step answers given so far
 * @property {PitchSearch} [previous] the search before the last answer
 */

/** @returns {PitchSearch} */
export function startPitchSearch() {
  return { low: FREQUENCY_RANGE.min, high: FREQUENCY_RANGE.max, step: 0 };
}

/**
 * @param {PitchSearch} search
 * @returns {number} the tone to play now, in Hz: the middle of the range in octaves
 */
export function currentGuess({ low, high }) {
  return Math.round(Math.sqrt(low * high));
}

/**
 * @param {PitchSearch} search
 * @param {"higher" | "lower"} answer the ringing is higher or lower than the tone
 * @returns {PitchSearch}
 */
export function answerPitchSearch(search, answer) {
  const guess = Math.sqrt(search.low * search.high);
  return answer === "higher"
    ? { ...search, low: guess, step: search.step + 1, previous: search }
    : { ...search, high: guess, step: search.step + 1, previous: search };
}

/** @param {PitchSearch} search */
export function isPitchSearchDone(search) {
  return search.step >= PITCH_FINDER_STEPS;
}
