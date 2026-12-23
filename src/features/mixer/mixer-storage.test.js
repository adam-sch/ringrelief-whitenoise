import { describe, expect, it } from "vitest";
import { createInitialState } from "./mixer-state";
import {
  countMissingSounds,
  loadMixerState,
  parseMix,
  saveMixerState,
  STORAGE_KEY,
} from "./mixer-storage";

describe("mixer storage", () => {
  it("returns defaults when nothing is saved", () => {
    expect(loadMixerState()).toEqual(createInitialState());
  });

  it("round-trips settings but always starts paused", () => {
    const state = createInitialState();
    state.playing = true;
    state.masterVolume = 0.8;
    state.masterBalance = -0.2;
    state.sounds.tone = { enabled: true, volume: 0.3, balance: 0.6, frequency: 6000 };

    saveMixerState(state);
    const loaded = loadMixerState();

    expect(loaded.playing).toBe(false);
    expect(loaded.masterVolume).toBe(0.8);
    expect(loaded.masterBalance).toBe(-0.2);
    expect(loaded.sounds.tone).toEqual({
      enabled: true,
      steady: false,
      volume: 0.3,
      balance: 0.6,
      frequency: 6000,
    });
  });

  it("falls back to defaults for invalid or unknown values", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        masterVolume: 7,
        masterBalance: "left",
        sounds: {
          tone: { enabled: "yes", volume: 0.2, balance: -2, frequency: 99_999 },
          "white-noise": { enabled: true, frequency: 500, filter: "lowpass" },
          "pink-noise": { filter: "bandpass", frequency: 10 },
          rain: { enabled: true, volume: 1 },
        },
      }),
    );
    const defaults = createInitialState();
    const loaded = loadMixerState();

    expect(loaded.masterVolume).toBe(defaults.masterVolume);
    expect(loaded.masterBalance).toBe(defaults.masterBalance);
    expect(loaded.sounds.tone).toEqual({ ...defaults.sounds.tone, volume: 0.2 });
    expect(loaded.sounds["white-noise"]).toEqual({
      ...defaults.sounds["white-noise"],
      enabled: true,
      frequency: 500,
    });
    expect(loaded.sounds["pink-noise"]).toEqual({
      ...defaults.sounds["pink-noise"],
      filter: "bandpass",
    });
    expect(loaded.sounds).not.toHaveProperty("rain");
  });

  it("accepts only real filter widths, not inherited names", () => {
    const widthOf = (width) =>
      parseMix({ sounds: { "pink-noise": { width } } }).sounds["pink-noise"].width;

    expect(widthOf("narrow")).toBe("narrow");
    expect(widthOf("toString")).toBe("medium");
    expect(widthOf(["narrow"])).toBe("medium");
    expect(widthOf({ toString: 1, valueOf: 1 })).toBe("medium");
  });

  it("counts the sounds a mix had on that no longer exist", () => {
    const sounds = {
      gone: { enabled: true },
      "gone-too": { enabled: true },
      "gone-but-off": { enabled: false },
      "pink-noise": { enabled: true },
    };
    expect(countMissingSounds({ sounds })).toBe(2);
    expect(countMissingSounds({ sounds: "junk" })).toBe(0);
    expect(countMissingSounds(null)).toBe(0);
  });

  it("fills in settings added since the data was saved", () => {
    // Saved before noise sounds had a filter.
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ sounds: { "brown-noise": { enabled: true, volume: 0.7 } } }),
    );

    expect(loadMixerState().sounds["brown-noise"]).toEqual({
      enabled: true,
      steady: false,
      volume: 0.7,
      balance: 0,
      frequency: 1000,
      filter: "none",
      width: "medium",
      tone: 0,
    });
  });

  it("ignores corrupted data", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");

    expect(loadMixerState()).toEqual(createInitialState());
  });

  it("keeps working when storage is unavailable", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };

    expect(loadMixerState(broken)).toEqual(createInitialState());
    expect(saveMixerState(createInitialState(), broken)).toBe(false);
    expect(saveMixerState(createInitialState())).toBe(true);
  });

  it("keeps the shape of the drift, and gives older mixes the original one", () => {
    const original = { depth: 1, seconds: 8, sides: 0 };
    expect(parseMix({ drift: true, sounds: {} }).driftShape).toEqual(original);

    const shape = { depth: 2, seconds: 30, sides: 0.25 };
    expect(parseMix({ driftShape: shape, sounds: {} }).driftShape).toEqual(shape);
    const damaged = { depth: 99, seconds: "8", sides: 0.25 };
    expect(parseMix({ driftShape: damaged, sounds: {} }).driftShape).toEqual({
      ...original,
      sides: 0.25,
    });
  });
});
