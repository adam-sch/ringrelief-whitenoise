import { describe, expect, it } from "vitest";
import { describeBalance, nudge, snapToCenter } from "./BalanceSlider";

describe("snapToCenter", () => {
  it("snaps values within 5% of center to center", () => {
    expect(snapToCenter(4)).toBe(0);
    expect(snapToCenter(-5)).toBe(0);
    expect(snapToCenter(6)).toBe(6);
    expect(snapToCenter(-60)).toBe(-60);
  });
});

describe("nudge", () => {
  it("moves to the next multiple of 10 in the given direction", () => {
    expect(nudge(0, -1)).toBe(-10);
    expect(nudge(0, 1)).toBe(10);
    expect(nudge(23, 1)).toBe(30);
    expect(nudge(23, -1)).toBe(20);
    expect(nudge(-30, -1)).toBe(-40);
  });

  it("stops at the ends", () => {
    expect(nudge(100, 1)).toBe(100);
    expect(nudge(-95, -1)).toBe(-100);
  });
});

describe("describeBalance", () => {
  it("names the side", () => {
    expect(describeBalance(0)).toBe("Center");
    expect(describeBalance(-20)).toBe("20% left");
    expect(describeBalance(45)).toBe("45% right");
  });
});
