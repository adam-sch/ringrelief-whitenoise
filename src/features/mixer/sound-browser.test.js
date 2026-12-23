import { describe, expect, it } from "vitest";
import {
  MAIN_SCREEN_LIMIT,
  STARS_STORAGE_KEY,
  categoriesWithSounds,
  isStarred,
  loadStars,
  mainScreenSounds,
  searchSounds,
  updateStars,
  withStar,
} from "./sound-browser";

const credit = (title, author) => ({
  title,
  author,
  url: "https://freesound.org/",
  license: "CC0-1.0",
});
const rec = (id, category, extra = {}) => ({
  id,
  label: id,
  category,
  kind: "recording",
  url: `/sounds/${id}.ogg`,
  credit: credit(`${id} original`, "someone"),
  ...extra,
});

// Six in "rain" (two curated), two in "fan".
const SOUNDS = [
  rec("r1", "rain", { top: true }),
  rec("r2", "rain"),
  rec("r3", "rain", { top: true }),
  rec("r4", "rain"),
  rec("r5", "rain", { label: "Rain on a café roof" }),
  rec("r6", "rain", { credit: credit("Sous la pluie", "Zoë") }),
  rec("f1", "fan"),
  rec("f2", "fan"),
];
const off = () => false;
const ids = (sounds) => sounds.map((sound) => sound.id);

describe("main screen", () => {
  it("shows a small category whole", () => {
    expect(SOUNDS.filter((s) => s.category === "fan").length).toBeLessThanOrEqual(
      MAIN_SCREEN_LIMIT,
    );
    expect(mainScreenSounds("fan", {}, off, SOUNDS)).toEqual({
      shown: [SOUNDS[6], SOUNDS[7]],
      hidden: 0,
    });
  });

  it("shows only the curated picks of a big category", () => {
    const { shown, hidden } = mainScreenSounds("rain", {}, off, SOUNDS);
    expect(ids(shown)).toEqual(["r1", "r3"]);
    expect(hidden).toBe(4);
  });

  it("also shows any sound that is on, in catalog order", () => {
    const { shown, hidden } = mainScreenSounds("rain", {}, (id) => id === "r2", SOUNDS);
    expect(ids(shown)).toEqual(["r1", "r2", "r3"]);
    expect(hidden).toBe(3);
  });

  it("follows stars over the defaults", () => {
    const stars = { r4: true, r1: false, f2: false };
    expect(ids(mainScreenSounds("rain", stars, off, SOUNDS).shown)).toEqual(["r3", "r4"]);
    expect(ids(mainScreenSounds("fan", stars, off, SOUNDS).shown)).toEqual(["f1"]);
    expect(isStarred(SOUNDS[3], stars, SOUNDS)).toBe(true);
    expect(isStarred(SOUNDS[3], {}, SOUNDS)).toBe(false);
  });

  it("reads only a sound's own star, not an inherited name", () => {
    expect(isStarred(rec("toString", "rain"), {}, SOUNDS)).toBe(false);
  });

  it("lists only categories that have sounds, in display order", () => {
    expect(categoriesWithSounds(SOUNDS).map((c) => c.id)).toEqual(["rain", "fan"]);
  });
});

describe("searchSounds", () => {
  it("matches labels ignoring case and accents", () => {
    expect(ids(searchSounds("CAFE", null, SOUNDS))).toEqual(["r5"]);
  });

  it("matches the original title, the author and the category name", () => {
    expect(ids(searchSounds("pluie", null, SOUNDS))).toEqual(["r6"]);
    expect(ids(searchSounds("zoe", null, SOUNDS))).toEqual(["r6"]);
    expect(ids(searchSounds("fans", null, SOUNDS))).toEqual(["f1", "f2"]);
  });

  it("needs every word to match, and can stay in one category", () => {
    expect(ids(searchSounds("rain roof", null, SOUNDS))).toEqual(["r5"]);
    expect(ids(searchSounds("", "fan", SOUNDS))).toEqual(["f1", "f2"]);
    expect(ids(searchSounds("café", "fan", SOUNDS))).toEqual([]);
  });
});

describe("stars storage", () => {
  const save = (value) => localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify(value));

  it("round-trips", () => {
    const stars = { "pink-noise": false, "crickets-thailand": true };
    expect(updateStars(() => stars)).toEqual({ stars, saved: true });
    expect(loadStars()).toEqual(stars);
  });

  it("drops bad values", () => {
    save({ "pink-noise": "yes", tone: false });
    expect(loadStars()).toEqual({ tone: false });
    localStorage.setItem(STARS_STORAGE_KEY, "not json");
    expect(loadStars()).toEqual({});
  });

  it("keeps stars of sounds it doesn't know, and stars another tab set", () => {
    save({ gone: true, tone: false });
    updateStars((stars) => withStar(stars, SOUNDS[1], true));
    expect(loadStars()).toEqual({ gone: true, tone: false, r2: true });
  });

  it("says when the stars could not be saved", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(updateStars(() => ({ tone: false }), full)).toEqual({
      stars: { tone: false },
      saved: false,
    });
  });
});
