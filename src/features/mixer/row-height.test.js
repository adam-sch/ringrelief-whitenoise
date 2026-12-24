import { expect, it } from "vitest";
import { rowHeight } from "./row-height";

it("shares the room, up to a point", () => {
  expect(rowHeight(1, 400)).toBe(92);
  expect(rowHeight(5, 400)).toBe(80);
  expect(rowHeight(8, 400)).toBe(50);
});

it("cuts through the last row in sight when there are more than fit", () => {
  for (const room of [260, 333, 400, 500]) {
    const height = rowHeight(12, room);
    expect(height).toBeGreaterThanOrEqual(50);
    expect((room / height) % 1).toBeCloseTo(0.45);
  }
});
