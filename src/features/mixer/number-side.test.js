import { describe, expect, it } from "vitest";
import { chooseSide, needleLimits } from "./number-side";

const room = { width: 412, edge: 20, wide: 130 };

describe("chooseSide", () => {
  it("moves the number away once the needle comes close", () => {
    // On the right the number starts at 262.
    expect(chooseSide(room, "right", 200, true)).toBe("right");
    expect(chooseSide(room, "right", 235, true)).toBe("left");
  });

  it("waits longer while a finger is down", () => {
    expect(chooseSide(room, "right", 235, false)).toBe("right");
    expect(chooseSide(room, "right", 245, false)).toBe("left");
  });

  it("doesn't trade places back and forth for a small move", () => {
    let side = "right";
    const seen = [];
    for (const needle of [230, 236, 230, 236, 226, 236]) {
      const next = chooseSide(room, side, needle, true);
      if (next !== side) seen.push(needle);
      side = next;
    }
    expect(seen).toEqual([230]);
  });

  it("stays where it is if the other side is hardly better", () => {
    const narrow = { width: 280, edge: 16, wide: 118 };
    expect(chooseSide(narrow, "right", 142, true)).toBe("right");
    expect(chooseSide(narrow, "left", 142, true)).toBe("left");
  });
});

describe("needleLimits", () => {
  it("keeps a fine drag off the number and the edge", () => {
    expect(needleLimits(room, "right", 100)).toEqual([26, 222]);
    expect(needleLimits(room, "left", 300)).toEqual([190, 386]);
    expect(needleLimits(room, null, 100)).toEqual([26, 386]);
  });

  it("never makes a needle jump that is already past them", () => {
    expect(needleLimits(room, "right", 5)).toEqual([5, 222]);
    expect(needleLimits(room, "right", 240)).toEqual([26, 240]);
  });
});
