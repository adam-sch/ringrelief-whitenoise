import { expect, it } from "vitest";
import { rowHeight } from "./row-height";

it("shares the room, up to a point", () => {
  expect(rowHeight(1, 600)).toBe(108);
  expect(rowHeight(6, 600)).toBe(100);
  expect(rowHeight(8, 600)).toBe(75);
});

it("cuts through the last row in sight when there are more than fit", () => {
  for (const room of [260, 333, 400, 600]) {
    const height = rowHeight(12, room);
    expect(height).toBeGreaterThanOrEqual(72);
    expect((room / height) % 1).toBeCloseTo(0.45);
  }
});
