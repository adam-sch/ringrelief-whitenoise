import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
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

  it("has a file and a credit for every recording", () => {
    for (const sound of SOUNDS.filter((s) => s.kind === "recording")) {
      expect(existsSync(join("public", sound.url)), sound.url).toBe(true);
      expect(sound.credit.url).toMatch(/^https:\/\/freesound\.org\//);
    }
  });
});
