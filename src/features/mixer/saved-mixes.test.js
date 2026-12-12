import { beforeEach, describe, expect, it } from "vitest";
import { createInitialState } from "./mixer-state";
import { toMix } from "./mixer-storage";
import {
  loadSavedMixes,
  MIXES_STORAGE_KEY,
  normalizeMixName,
  storeSavedMixes,
  withMix,
  withoutMix,
} from "./saved-mixes";

const mixWith = (overrides) => ({ ...toMix(createInitialState()), ...overrides });

describe("saved mixes", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips through storage", () => {
    const mixes = [{ name: "Bedtime", mix: mixWith({ masterVolume: 0.3 }) }];
    storeSavedMixes(mixes);
    expect(loadSavedMixes()).toEqual(mixes);
  });

  it("drops unnamed entries and repairs invalid values", () => {
    localStorage.setItem(
      MIXES_STORAGE_KEY,
      JSON.stringify([
        { name: "  ", mix: {} },
        { mix: {} },
        { name: "Odd", mix: { masterVolume: 7 } },
      ]),
    );
    expect(loadSavedMixes()).toEqual([{ name: "Odd", mix: mixWith({}) }]);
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

  it("requires a name and tidies it", () => {
    expect(() => withMix([], "   ", mixWith({}))).toThrow("name");
    expect(normalizeMixName("  Rain   and\tfan ")).toBe("Rain and fan");
    expect(normalizeMixName("x".repeat(100))).toHaveLength(40);
  });
});
