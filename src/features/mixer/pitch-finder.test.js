import { describe, expect, it } from "vitest";
import {
  answerPitchSearch,
  currentGuess,
  isPitchSearchDone,
  PITCH_FINDER_STEPS,
  startPitchSearch,
} from "./pitch-finder";

/** Answers as someone with a ringing at `target` Hz would. */
function find(target) {
  let search = startPitchSearch();
  while (!isPitchSearchDone(search)) {
    search = answerPitchSearch(search, target > currentGuess(search) ? "higher" : "lower");
  }
  return currentGuess(search);
}

describe("pitch finder", () => {
  it("starts in the middle of the range in octaves", () => {
    expect(currentGuess(startPitchSearch())).toBe(1414);
  });

  it(`lands within a tenth of an octave of the ringing in ${PITCH_FINDER_STEPS} answers`, () => {
    for (const target of [130, 440, 1000, 4000, 6300, 9000, 15_000]) {
      const octavesOff = Math.abs(Math.log2(find(target) / target));
      expect(octavesOff).toBeLessThan(0.1);
    }
  });

  it("halves the range, measured in octaves, with each answer", () => {
    const start = startPitchSearch();
    const after = answerPitchSearch(start, "lower");
    expect(after).toEqual({ low: 125, high: Math.sqrt(125 * 16_000), step: 1, previous: start });
  });
});
