import { describe, expect, it } from "vitest";
import { createLimiter } from "./limiter";
import { FakeAudioContext } from "./testing/fake-audio-context";

/**
 * The level that comes out of the limiter for a steady signal, worked out from its node
 * parameters with the Web Audio spec's formulas (compression curve, make-up gain).
 *
 * @param {ReturnType<typeof createLimiter>} limiter
 * @param {number} db input peak, in dB below full scale
 */
function outputLevel({ input: { threshold, knee, ratio }, output }, db) {
  expect(knee.value).toBe(0); // the curve below has no knee
  const curve = (level) =>
    level <= threshold.value ? level : threshold.value + (level - threshold.value) / ratio.value;
  const makeUp = 0.6 * -curve(0);
  return curve(db) + makeUp + 20 * Math.log10(output.gain.value);
}

describe("createLimiter", () => {
  it("leaves anything that peaks up to −3 dB exactly as loud as it was", () => {
    const limiter = createLimiter(new FakeAudioContext());

    for (const level of [-60, -18, -12, -3.01, -3]) {
      expect(outputLevel(limiter, level)).toBeCloseTo(level, 6);
    }
  });

  it("holds louder signals just above that", () => {
    const limiter = createLimiter(new FakeAudioContext());

    expect(outputLevel(limiter, 0)).toBeCloseTo(-2.85);
    expect(outputLevel(limiter, 17)).toBeCloseTo(-2);
  });
});
