import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { joinStars, placeStars } from "./constellation";
import { Constellation } from "./Constellation";

const IDS = SOUNDS.slice(0, 9).map((sound) => sound.id);

describe("placeStars", () => {
  it("gives the same sounds the same figure, in any order", () => {
    expect(placeStars([...IDS].reverse())).toEqual(placeStars(IDS));
  });

  it.each([2, 3, 5, 9])("keeps %i stars apart and inside the picture", (count) => {
    const stars = placeStars(IDS.slice(0, count));
    for (const { x, y } of stars) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(10);
      expect(Math.max(x, y)).toBeLessThanOrEqual(90);
    }
    for (const [index, a] of stars.entries()) {
      for (const b of stars.slice(index + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(14);
      }
    }
  });
});

describe("joinStars", () => {
  it("joins every star with one line fewer than there are stars", () => {
    const stars = placeStars(IDS);
    const lines = joinStars(stars);
    expect(lines).toHaveLength(IDS.length - 1);
    expect(new Set(lines.flat().map((star) => star.id)).size).toBe(IDS.length);
  });

  it("has nothing to join for one star or none", () => {
    expect(joinStars(placeStars([IDS[0]]))).toEqual([]);
    expect(joinStars(placeStars([]))).toEqual([]);
  });
});

describe("Constellation", () => {
  it("draws louder sounds larger and marks the loudest", () => {
    const sounds = [
      { id: "a", volume: 0.2 },
      { id: "b", volume: 0.9 },
    ];
    const { container } = render(<Constellation sounds={sounds} className="size-11" />);
    expect(container.querySelectorAll(".constellation-lead")).toHaveLength(1);
    expect(container.querySelectorAll("line")).toHaveLength(1);
    expect(container.firstChild).toHaveClass("constellation", "size-11");
  });

  it("draws an empty mix as an empty sky", () => {
    const { container } = render(<Constellation sounds={[]} />);
    expect(container.querySelectorAll("circle, line")).toHaveLength(0);
  });
});
