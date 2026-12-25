import { describe, expect, it } from "vitest";
import { beamAt, shade } from "./light";
import { Matter, Stage } from "./matter";

const BEAM = {
  fromX: 30,
  fromY: 20,
  toX: 60,
  toY: 140,
  bend: 2,
  strength: 1.12,
  lamp: 1,
  spread: 1.14,
};

/** A white wall in full light, the brightest thing there can be. */
function shadeWall(calm, beam = BEAM) {
  const matter = new Matter(100, 160);
  matter.thing(255);
  matter.rect(0, 0, 100, 160, "#ffffff");
  matter.findEdges();
  const out = new Uint32Array(100 * 160);
  shade(out, new Stage(matter, matter), new Uint8Array(160).fill(1), {
    beam,
    fires: [{ x: 70, y: 100, r: 30, strength: 0.6 }],
    calm: new Float32Array(160).fill(calm),
    words: new Float32Array(100).fill(1),
    drift: 0,
    columnWidth: 100,
    px: 2,
  });
  return out;
}

const linear = (part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
const luminance = (pixel) =>
  0.2126 * linear((pixel & 255) / 255) +
  0.7152 * linear(((pixel >> 8) & 255) / 255) +
  0.0722 * linear(((pixel >> 16) & 255) / 255);
const brightest = (pixels) => pixels.reduce((most, pixel) => Math.max(most, luminance(pixel)), 0);

describe("the light of the lantern", () => {
  it("goes from the knob to the needle", () => {
    expect(beamAt(BEAM, BEAM.fromY)).toBe(30);
    expect(beamAt(BEAM, BEAM.toY)).toBe(60);
    expect(beamAt(BEAM, 80)).toBeLessThan(45);
    const rising = { ...BEAM, fromY: 140, toY: 20 };
    expect(beamAt(rising, 140)).toBe(30);
    expect(beamAt(rising, 20)).toBe(60);
  });

  it("never gets too bright, least of all behind words", () => {
    expect(brightest(shadeWall(0))).toBeLessThan(0.45);
    // Away from the bar in hand, which has no words.
    expect(brightest(shadeWall(1).subarray(40 * 100))).toBeLessThan(0.042);
  });
});
