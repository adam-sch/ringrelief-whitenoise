import { describe, expect, it } from "vitest";
import { drawScale } from "./draw-scale";
import { SCALES } from "./scales";

const WIDTH = 400;

/** Remembers what is drawn, and how strongly. */
function draw(look) {
  const drawn = { bars: [], labels: {} };
  const context = {
    globalAlpha: 1,
    fillStyle: "",
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: (text) => ({ width: text.length * 9 }),
    fillRect(x, y, width, height) {
      drawn.bars.push({ x, y, width, height, color: this.fillStyle, alpha: this.globalAlpha });
    },
    fillText(text, x) {
      if (this.globalAlpha > 0.01) drawn.labels[text] = { x, alpha: this.globalAlpha };
    },
  };
  drawScale(/** @type {any} */ (context), {
    scale: SCALES.level,
    value: 50,
    max: 100,
    needle: 200,
    px: 80,
    zoom: 1,
    width: WIDTH,
    height: 60,
    band: 26,
    rising: false,
    font: "",
    colors: { ink: "ink", ground: "ground", fill: "fill", held: "held" },
    even: 0.8,
    glow: 0,
    ...look,
  });
  return drawn;
}

describe("drawScale", () => {
  it("is filled up to the needle, as strongly as the bars", () => {
    const { bars } = draw();
    expect(bars[0]).toMatchObject({ x: 0, width: WIDTH, height: 26, color: "ground" });
    expect(bars[1]).toMatchObject({ x: 0, width: 200, color: "fill", alpha: 0.8 });
  });

  it("ends where the values end", () => {
    const { bars, labels } = draw({ value: 0 });
    expect(bars[0]).toMatchObject({ x: 200, width: 200 });
    expect(Object.keys(labels)).toEqual(["0%", "1%", "2%"]);
  });

  it("shows what lies past the volume limit only faintly", () => {
    const { labels } = draw({ max: 50 });
    expect(labels["51%"].alpha).toBeLessThan(labels["49%"].alpha / 2);
  });

  it("names the whole range from afar, with both ends in view", () => {
    const { labels } = draw({ needle: 200, px: 3.9, zoom: 0 });
    expect(Object.keys(labels)).toEqual(["0%", "20%", "40%", "60%", "80%", "100%"]);
    expect(labels["0%"].x).toBeGreaterThanOrEqual(9);
    expect(labels["100%"].x).toBeLessThanOrEqual(WIDTH - 18);
  });

  it("has its marks at the bottom where it opens upward", () => {
    const { bars } = draw({ rising: true });
    expect(bars.slice(2).every(({ y, height }) => y + height === 60)).toBe(true);
  });
});
