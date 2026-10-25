import { describe, expect, it } from "vitest";
import { AMBIENT_PROCESSORS, NOISE_COLORS } from "@/lib/audio/constants";
import { CATEGORIES, SOUNDS } from "./sounds";

describe("sound catalog", () => {
  it("has unique ids", () => {
    const ids = SOUNDS.map((sound) => sound.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts every sound in a known category, and every category has sounds", () => {
    const categoryIds = CATEGORIES.map((category) => category.id);
    for (const sound of SOUNDS) {
      expect(categoryIds).toContain(sound.category);
    }
    for (const id of categoryIds) {
      expect(SOUNDS.some((sound) => sound.category === id)).toBe(true);
    }
  });

  it("only references generators and colors the engine supports", () => {
    for (const sound of SOUNDS) {
      if (sound.kind === "ambient") expect(AMBIENT_PROCESSORS).toHaveProperty(sound.generator);
      if (sound.kind === "noise") expect(NOISE_COLORS).toContain(sound.color);
    }
  });
});
