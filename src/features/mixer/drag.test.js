import { describe, expect, it } from "vitest";
import { isScrollAfterAll, readDirection, valueAtLift } from "./drag";

describe("readDirection", () => {
  it("waits until the finger has gone somewhere", () => {
    expect(readDirection(8, 4)).toBe("waiting");
  });

  it("only takes clearly sideways movement", () => {
    expect(readDirection(-14, 3)).toBe("drag");
    expect(readDirection(10, 10)).toBe("waiting");
    expect(readDirection(20, 20)).toBe("other");
    expect(readDirection(2, 30)).toBe("other");
  });
});

describe("isScrollAfterAll", () => {
  it("is a drag that soon turned up or down", () => {
    expect(isScrollAfterAll(12, 30, 14)).toBe(true);
    expect(isScrollAfterAll(12, 30, 80)).toBe(false); // a real drag, now wandering
    expect(isScrollAfterAll(30, 20, 30)).toBe(false);
  });
});

describe("valueAtLift", () => {
  const trail = [
    { time: 0, x: 0, value: 10 },
    { time: 100, x: 80, value: 30 },
    { time: 380, x: 84, value: 31 },
  ];

  it("leaves out the roll of a lifting finger", () => {
    expect(valueAtLift(trail, 400)).toBe(30);
  });

  it("keeps where a quick drag ended", () => {
    expect(valueAtLift(trail.slice(0, 2), 105)).toBe(30);
    expect(valueAtLift([trail[1]], 105)).toBe(30);
  });

  it("keeps where a slow drag ended, although its last moment went no further than a roll", () => {
    const slow = Array.from({ length: 20 }, (_, i) => ({ time: i * 30, x: i, value: i }));
    expect(valueAtLift(slow, 572)).toBe(19);
  });
});
