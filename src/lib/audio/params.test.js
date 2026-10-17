import { describe, expect, it } from "vitest";
import { MAX_FREQUENCY, MIN_FREQUENCY } from "./constants";
import { clampFrequency, volumeToGain } from "./params";

describe("volumeToGain", () => {
  it("maps the ends of the range to silence and unity gain", () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(1)).toBe(1);
  });

  it("follows a cubic curve, about −18 dB at the midpoint", () => {
    expect(volumeToGain(0.5)).toBeCloseTo(0.125);
    expect(20 * Math.log10(volumeToGain(0.5))).toBeCloseTo(-18.06, 1);
  });

  it("clamps out-of-range input", () => {
    expect(volumeToGain(-0.5)).toBe(0);
    expect(volumeToGain(2)).toBe(1);
  });

  it("rejects non-numeric input", () => {
    expect(() => volumeToGain(Number.NaN)).toThrow(RangeError);
    expect(() => volumeToGain(undefined)).toThrow(RangeError);
  });
});

describe("clampFrequency", () => {
  it("passes through frequencies in the audible range", () => {
    expect(clampFrequency(4000)).toBe(4000);
  });

  it("clamps to the audible range", () => {
    expect(clampFrequency(1)).toBe(MIN_FREQUENCY);
    expect(clampFrequency(96_000)).toBe(MAX_FREQUENCY);
  });

  it("rejects non-numeric input", () => {
    expect(() => clampFrequency(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
