import { describe, expect, it } from "vitest";
import {
  createInitialState,
  DEFAULT_TONE_FREQUENCY,
  mixerReducer,
  TONE_FREQUENCY_RANGE,
} from "./mixer-state";

const SOUNDS = [
  { id: "white-noise", label: "White noise", kind: "noise", color: "white" },
  { id: "tone", label: "Pure tone", kind: "tone" },
];

describe("createInitialState", () => {
  it("starts paused with every sound off; only tones get a frequency", () => {
    const state = createInitialState(SOUNDS);

    expect(state.playing).toBe(false);
    expect(state.sounds["white-noise"]).toEqual({ enabled: false, volume: 0.5 });
    expect(state.sounds.tone).toEqual({
      enabled: false,
      volume: 0.5,
      frequency: DEFAULT_TONE_FREQUENCY,
    });
  });
});

describe("mixerReducer", () => {
  const initial = createInitialState(SOUNDS);

  it("plays and pauses", () => {
    const playing = mixerReducer(initial, { type: "play" });

    expect(playing.playing).toBe(true);
    expect(mixerReducer(playing, { type: "pause" }).playing).toBe(false);
  });

  it("toggles a sound without touching its other settings", () => {
    const state = mixerReducer(initial, { type: "toggleSound", id: "tone" });

    expect(state.sounds.tone).toEqual({ ...initial.sounds.tone, enabled: true });
    expect(state.sounds["white-noise"]).toBe(initial.sounds["white-noise"]);
  });

  it("clamps volumes to 0–1", () => {
    expect(mixerReducer(initial, { type: "setMasterVolume", volume: 1.5 }).masterVolume).toBe(1);
    expect(
      mixerReducer(initial, { type: "setSoundVolume", id: "white-noise", volume: -1 }).sounds[
        "white-noise"
      ].volume,
    ).toBe(0);
  });

  it("clamps tone frequency to the control's range", () => {
    const state = mixerReducer(initial, { type: "setSoundFrequency", id: "tone", frequency: 1 });

    expect(state.sounds.tone.frequency).toBe(TONE_FREQUENCY_RANGE.min);
  });

  it("does not mutate the previous state", () => {
    const before = structuredClone(initial);
    mixerReducer(initial, { type: "toggleSound", id: "tone" });

    expect(initial).toEqual(before);
  });

  it("rejects unknown sounds and actions", () => {
    expect(() => mixerReducer(initial, { type: "toggleSound", id: "rain" })).toThrow(
      /Unknown sound/,
    );
    expect(() => mixerReducer(initial, { type: "shuffle" })).toThrow(/Unknown action/);
  });
});
