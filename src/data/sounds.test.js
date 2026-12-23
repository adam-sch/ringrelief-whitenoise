import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAIN_SCREEN_LIMIT, mainScreenSounds } from "@/features/mixer/sound-browser";
import { CATEGORIES, SOUNDS } from "./sounds";

const PLACES = {
  catalog: "the catalog (src/data/sounds.js)",
  files: "public/sounds",
  docs: "the table in docs/sounds.md",
};

/**
 * Loops that are in some of the three places but not all, one line per loop.
 *
 * @param {Record<keyof typeof PLACES, string[]>} names file names per place
 */
function incompleteLoops(names) {
  const places = /** @type {(keyof typeof PLACES)[]} */ (Object.keys(PLACES));
  const all = [...new Set(places.flatMap((place) => names[place]))].sort();
  return all.flatMap((name) => {
    const missing = places.filter((place) => !names[place].includes(name));
    if (missing.length === 0) return [];
    const present = places.filter((place) => names[place].includes(name));
    const list = (/** @type {typeof places} */ some) => some.map((p) => PLACES[p]).join(" and ");
    return [`${name} is in ${list(present)} but not in ${list(missing)}`];
  });
}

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

  it("ignores curated picks in a category small enough to show whole", () => {
    const recording = SOUNDS.find((sound) => sound.kind === "recording");
    const small = Array.from({ length: MAIN_SCREEN_LIMIT }, (_, index) => ({
      ...recording,
      id: `fan-${index}`,
      category: "fan",
      top: index === 0,
    }));
    expect(mainScreenSounds("fan", {}, () => false, small)).toEqual({ shown: small, hidden: 0 });
  });

  it("has a Freesound credit for every recording", () => {
    for (const sound of SOUNDS.filter((s) => s.kind === "recording")) {
      expect(sound.credit.url, sound.id).toMatch(/^https:\/\/freesound\.org\//);
    }
  });

  it("has the same recordings in the catalog, public/sounds and docs/sounds.md", () => {
    const names = {
      catalog: SOUNDS.filter((s) => s.kind === "recording").map((s) =>
        // Without the version in the address (`?v=…`).
        s.url.replace("/sounds/", "").replace(/\?.*/, ""),
      ),
      files: readdirSync("public/sounds"),
      docs: Array.from(
        readFileSync("docs/sounds.md", "utf8").matchAll(/^\| `([^`]+)`/gm),
        (match) => match[1],
      ),
    };
    expect(names.catalog.length).toBeGreaterThan(0);
    expect(incompleteLoops(names)).toEqual([]);
    // A loop listed twice in one place.
    expect(new Set(names.catalog).size).toBe(names.catalog.length);
    expect(new Set(names.docs).size).toBe(names.docs.length);
  });

  it("says where a half-removed recording is left", () => {
    expect(
      incompleteLoops({
        catalog: ["a.ogg"],
        files: ["a.ogg", "b.ogg"],
        docs: ["a.ogg", "b.ogg"],
      }),
    ).toEqual([
      "b.ogg is in public/sounds and the table in docs/sounds.md but not in the catalog (src/data/sounds.js)",
    ]);
  });
});
