import { describe, expect, it } from "vitest";
import { Layer } from "./layer";
import { backHill, frontHill, paintMoon } from "./logo";
import { approach, noise, noise2 } from "./math";
import { cloudLayer, FLAME_PICTURES, flameLayer, glowLayer, paintPine } from "./nature";
import * as sprites from "./sprites";

const painted = (layer) => layer.pixels.filter(Boolean).length;

describe("Layer", () => {
  it("keeps colors in the byte order of a canvas and ignores what lies outside", () => {
    const layer = new Layer(2, 2);
    layer.put(1.7, 0.2, "#123456");
    layer.put(-0.5, 0, "#ffffff");
    layer.put(0, 2, "#ffffff");
    expect([...new Uint8ClampedArray(layer.pixels.buffer).slice(4, 8)]).toEqual([
      0x12, 0x34, 0x56, 255,
    ]);
    expect(painted(layer)).toBe(1);
  });

  it("dithers between two colors and stays within the ramp", () => {
    const layer = new Layer(4, 4);
    const fill = (value) => {
      for (let i = 0; i < 16; i++) layer.ramp(i % 4, i >> 2, ["#000001", "#000002"], value, 1);
      return new Set(layer.pixels).size;
    };
    expect(fill(-3)).toBe(1);
    expect(fill(0.5)).toBe(2);
    expect(fill(99)).toBe(1);
  });
});

describe("shapes", () => {
  it("follows the hills of the icon", () => {
    expect(backHill(0)).toBeCloseTo(92, 0);
    expect(backHill(1)).toBeCloseTo(80, 0);
    expect(frontHill(0)).toBeCloseTo(104, 0);
    for (let at = 0; at <= 1; at += 0.01) {
      expect(backHill(at)).toBeLessThan(frontHill(at));
      expect(backHill(at)).toBeGreaterThan(75);
    }
  });

  it("paints a crescent, open to the upper right", () => {
    const layer = new Layer(41, 41);
    paintMoon(layer, 20, 20, 14, ["#000001", "#000002", "#000003", "#000004"]);
    expect(layer.pixels[20 * 41 + 8]).not.toBe(0);
    expect(layer.pixels[12 * 41 + 26]).toBe(0);
  });

  it("paints the same each time, at any size", () => {
    const pine = (height) => {
      const layer = new Layer(60, 160);
      paintPine(layer, 30, 150, height, ["#000001", "#000002", "#000003"], { seed: 4 });
      return layer.pixels;
    };
    for (const height of [6, 27, 140]) {
      expect(pine(height)).toEqual(pine(height));
      expect(pine(height).some(Boolean)).toBe(true);
    }
    const three = ["#000001", "#000002", "#000003"];
    for (let picture = 0; picture < FLAME_PICTURES; picture++) {
      expect(painted(flameLayer(12, picture, three))).toBeGreaterThan(20);
    }
    expect(painted(cloudLayer(40, three, 2))).toBeGreaterThan(40);
    expect(painted(glowLayer(10, { flat: 0.5 }))).toBeGreaterThan(20);
  });
});

describe("sprites", () => {
  it("use only letters of the palette, and can be turned around", () => {
    const { PALETTE, spriteLayer, KEEPER, KEEPER_LEGS, KEEPER_SITTING, CAT, LANTERN } = sprites;
    for (const rows of [KEEPER, ...KEEPER_LEGS, KEEPER_SITTING, CAT, LANTERN]) {
      expect([...rows.join("")].filter((letter) => letter !== "." && !PALETTE[letter])).toEqual([]);
      expect(painted(spriteLayer(rows, { flip: true }))).toBe(painted(spriteLayer(rows)));
    }
  });
});

describe("numbers", () => {
  it("stay in range, and approach a goal at the same pace in any steps", () => {
    for (let x = -5; x < 5; x += 0.37) {
      for (const value of [noise(x, 3), noise2(x, x * 2, 1)]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
    expect(approach(approach(0, 1, 0.1, 0.2), 1, 0.1, 0.2)).toBeCloseTo(approach(0, 1, 0.2, 0.2));
  });
});
