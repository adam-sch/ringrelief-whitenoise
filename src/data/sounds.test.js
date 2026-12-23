import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAIN_SCREEN_LIMIT } from "@/features/mixer/sound-browser";
import { CATEGORIES, SOUNDS } from "./sounds";

describe("sound catalog", () => {
  it("has unique ids", () => {
    const ids = SOUNDS.map((sound) => sound.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts every sound in a known category", () => {
    // Categories may be empty: they follow the sound library and fill in as loops land.
    const categoryIds = CATEGORIES.map((category) => category.id);
    expect(new Set(categoryIds).size).toBe(categoryIds.length);
    for (const sound of SOUNDS) {
      expect(categoryIds).toContain(sound.category);
    }
  });

  it("marks curated picks only in categories too big to show whole", () => {
    for (const sound of SOUNDS.filter((s) => s.top)) {
      const size = SOUNDS.filter((s) => s.category === sound.category).length;
      expect(size, sound.id).toBeGreaterThan(MAIN_SCREEN_LIMIT);
    }
  });

  it("has a file and a credit for every recording", () => {
    for (const sound of SOUNDS.filter((s) => s.kind === "recording")) {
      expect(existsSync(join("public", sound.url.split("?")[0])), sound.url).toBe(true);
      expect(sound.credit.url).toMatch(/^https:\/\/freesound\.org\//);
    }
  });
});
