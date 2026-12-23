import { beforeEach, describe, expect, it } from "vitest";
import { createInitialState } from "./mixer-state";
import { parseMix, toMix } from "./mixer-storage";
import {
  loadSavedMixes,
  MIXES_STORAGE_KEY,
  normalizeMixName,
  updateSavedMixes,
  withMix,
  withMixAt,
  withoutMix,
} from "./saved-mixes";

const mixWith = (overrides) => ({ ...toMix(createInitialState()), ...overrides });

describe("saved mixes", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips through storage", () => {
    const mixes = [{ name: "Bedtime", mix: mixWith({ masterVolume: 0.3 }) }];
    expect(updateSavedMixes(() => mixes)).toEqual({ mixes, saved: true });
    expect(loadSavedMixes()).toEqual(mixes);
  });

  it("drops unnamed entries, and repairs invalid values when a mix is loaded", () => {
    localStorage.setItem(
      MIXES_STORAGE_KEY,
      JSON.stringify([
        { name: "  ", mix: {} },
        { mix: {} },
        { name: "Odd", mix: { masterVolume: 7 } },
      ]),
    );
    const mixes = loadSavedMixes();
    expect(mixes.map((entry) => entry.name)).toEqual(["Odd"]);
    expect(parseMix(mixes[0].mix)).toEqual(mixWith({}));
  });

  it("keeps sounds it doesn't know when another mix is saved", () => {
    const odd = { name: "Odd", mix: { sounds: { gone: { enabled: true, volume: 0.4 } } } };
    localStorage.setItem(MIXES_STORAGE_KEY, JSON.stringify([odd]));
    updateSavedMixes((mixes) => withMix(mixes, "Other", mixWith({})));

    expect(loadSavedMixes()).toEqual([odd, { name: "Other", mix: mixWith({}) }]);
  });

  it("says when the list could not be saved", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(updateSavedMixes((mixes) => withMix(mixes, "A", mixWith({})), full).saved).toBe(false);
  });

  it("returns no mixes for missing or corrupt data", () => {
    expect(loadSavedMixes()).toEqual([]);
    localStorage.setItem(MIXES_STORAGE_KEY, "{not json");
    expect(loadSavedMixes()).toEqual([]);
  });

  it("adds new names and replaces a mix with the same name in place", () => {
    const a = mixWith({ masterVolume: 0.1 });
    const b = mixWith({ masterVolume: 0.2 });
    const c = mixWith({ masterVolume: 0.3 });
    let mixes = withMix([], "Night", a);
    mixes = withMix(mixes, "Focus", b);
    mixes = withMix(mixes, " night ", c);

    expect(mixes).toEqual([
      { name: "night", mix: c },
      { name: "Focus", mix: b },
    ]);
    expect(withoutMix(mixes, "Focus")).toEqual([{ name: "night", mix: c }]);
  });

  it("puts a deleted mix back in its place, unless the name is taken again", () => {
    const [a, b, c] = ["A", "B", "C"].map((name) => ({ name, mix: mixWith({}) }));
    expect(withMixAt([a, c], 1, b)).toEqual([a, b, c]);
    expect(withMixAt([], 4, b)).toEqual([b]);

    const newer = { name: "b", mix: mixWith({ masterVolume: 0.9 }) };
    expect(withMixAt([a, newer], 1, b)).toEqual([a, newer]);
  });

  it("requires a name and tidies it", () => {
    expect(() => withMix([], "   ", mixWith({}))).toThrow("name");
    expect(normalizeMixName("  Rain   and\tfan ")).toBe("Rain and fan");
    expect(normalizeMixName("x".repeat(100))).toHaveLength(40);
  });
});
