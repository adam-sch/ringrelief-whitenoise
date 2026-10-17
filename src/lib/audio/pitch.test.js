import { describe, expect, it } from "vitest";
import { frequencyToPosition, positionToFrequency, shiftByCents } from "./pitch";

describe("positionToFrequency / frequencyToPosition", () => {
  const min = 125;
  const max = 16_000;

  it("maps the ends of the control to the ends of the range", () => {
    expect(positionToFrequency(0, min, max)).toBe(125);
    expect(positionToFrequency(1, min, max)).toBeCloseTo(16_000);
  });

  it("gives every octave an equal share of the control", () => {
    // 125 Hz → 16 kHz is exactly 7 octaves.
    expect(positionToFrequency(1 / 7, min, max)).toBeCloseTo(250);
    expect(positionToFrequency(0.5, min, max)).toBeCloseTo(1414.2, 1);
  });

  it("round-trips", () => {
    expect(positionToFrequency(frequencyToPosition(6000, min, max), min, max)).toBeCloseTo(6000);
  });

  it("clamps out-of-range values", () => {
    expect(positionToFrequency(2, min, max)).toBeCloseTo(16_000);
    expect(frequencyToPosition(20, min, max)).toBe(0);
  });
});

describe("shiftByCents", () => {
  it("moves by musical intervals", () => {
    expect(shiftByCents(440, 1200)).toBeCloseTo(880);
    expect(shiftByCents(440, -1200)).toBeCloseTo(220);
    expect(shiftByCents(440, 100)).toBeCloseTo(466.16, 2);
  });
});
