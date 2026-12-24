// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  describeBalance,
  describeDepth,
  describeMinutes,
  describePercent,
  describeShift,
  describeTone,
  formatRemaining,
  roundToStep,
  shortDuration,
} from "./describe";

describe("values in words", () => {
  it("shows a tenth of a percent only when it is set that finely", () => {
    expect(describePercent(50)).toBe("50%");
    expect(describePercent(52.4)).toBe("52.4%");
  });

  it("names the side of a balance", () => {
    expect(describeBalance(0)).toBe("Center");
    expect(describeBalance(-20)).toBe("20% left");
    expect(describeBalance(3.5)).toBe("3.5% right");
  });

  it("names the direction of a tone and a pitch shift", () => {
    expect(describeTone(0)).toBe("Neutral");
    expect(describeTone(-40)).toBe("40% darker");
    expect(describeShift(0)).toBe("Original");
    expect(describeShift(3)).toBe("+3 semitones");
    expect(describeShift(-1)).toBe("−1 semitone");
  });

  it("gives the drift in dB, which never rises further than the original", () => {
    expect(describeDepth(1)).toBe("−4 to +1 dB");
    expect(describeDepth(2)).toBe("−8 to +1 dB");
  });

  it("formats lengths of time", () => {
    expect(describeMinutes(0)).toBe("Off");
    expect(describeMinutes(45)).toBe("45 min");
    expect(describeMinutes(120)).toBe("2 h");
    expect(describeMinutes(95)).toBe("1 h 35 min");
    expect(formatRemaining(3_909_000)).toBe("1:05:09");
    expect(formatRemaining(247_000)).toBe("4:07");
    expect(formatRemaining(-1)).toBe("0:00");
  });
});

describe("shortDuration", () => {
  it.each([
    [0, "0m"],
    [1, "1m"],
    [59, "59m"],
    [60, "1h"],
    [90, "1h 30m"],
    [120, "2h"],
  ])("writes %i minutes as %s", (minutes, text) => {
    expect(shortDuration(minutes)).toBe(text);
  });
});

describe("roundToStep", () => {
  it("leaves no floating-point residue", () => {
    expect(roundToStep(52.349, 0.1)).toBe(52.3);
    expect(roundToStep(-7.6, 1)).toBe(-8);
  });
});
