import { describe, expect, it } from "vitest";
import { createInitialState } from "./mixer-state";
import { loadMixerState, saveMixerState, STORAGE_KEY } from "./mixer-storage";

describe("mixer storage", () => {
  it("returns defaults when nothing is saved", () => {
    expect(loadMixerState()).toEqual(createInitialState());
  });

  it("round-trips settings but always starts paused", () => {
    const state = createInitialState();
    state.playing = true;
    state.masterVolume = 0.8;
    state.sounds.tone = { enabled: true, volume: 0.3, frequency: 6000 };

    saveMixerState(state);
    const loaded = loadMixerState();

    expect(loaded.playing).toBe(false);
    expect(loaded.masterVolume).toBe(0.8);
    expect(loaded.sounds.tone).toEqual({ enabled: true, volume: 0.3, frequency: 6000 });
  });

  it("falls back to defaults for invalid or unknown values", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        masterVolume: 7,
        sounds: {
          tone: { enabled: "yes", volume: 0.2, frequency: 99_999 },
          "white-noise": { enabled: true, frequency: 500 },
          rain: { enabled: true, volume: 1 },
        },
      }),
    );
    const defaults = createInitialState();
    const loaded = loadMixerState();

    expect(loaded.masterVolume).toBe(defaults.masterVolume);
    expect(loaded.sounds.tone).toEqual({ ...defaults.sounds.tone, volume: 0.2 });
    expect(loaded.sounds["white-noise"]).toEqual({ enabled: true, volume: 0.5 });
    expect(loaded.sounds).not.toHaveProperty("rain");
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
    expect(() => saveMixerState(createInitialState(), broken)).not.toThrow();
  });
});
