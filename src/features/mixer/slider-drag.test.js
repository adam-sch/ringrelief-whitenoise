import { describe, expect, it } from "vitest";
import { dragValue, isDrag, precisionAt, roundToStep } from "./slider-drag";

describe("precisionAt", () => {
  it("gets finer as the finger moves away, up or down", () => {
    expect([0, 49, 50, 129, 130, 400].map(precisionAt)).toEqual([1, 1, 5, 5, 20, 20]);
    expect(precisionAt(-60)).toBe(5);
  });
});

describe("isDrag", () => {
  it("needs some horizontal travel, and more of it than vertical", () => {
    expect(isDrag(7, 0)).toBe(false);
    expect(isDrag(8, 0)).toBe(true);
    expect(isDrag(-12, 4)).toBe(true);
    expect(isDrag(12, 30)).toBe(false);
  });
});

describe("dragValue", () => {
  const drag = { value: 50, travel: 400, min: 0, max: 100, precision: 1 };

  it("covers the range over the slider's length", () => {
    expect(dragValue({ ...drag, dx: 40 })).toBe(60);
    expect(dragValue({ ...drag, dx: -400 })).toBe(0);
  });

  it("moves less when finer", () => {
    expect(dragValue({ ...drag, dx: 40, precision: 20 })).toBe(50.5);
  });
});

describe("roundToStep", () => {
  it("leaves no floating-point residue", () => {
    expect(roundToStep(52.349, 0.1)).toBe(52.3);
    expect(roundToStep(-7.6, 1)).toBe(-8);
  });
});
