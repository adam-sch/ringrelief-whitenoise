import { describe, expect, it } from "vitest";
import {
  createInitialState,
  DEFAULT_FREQUENCY,
  mixerReducer,
  FREQUENCY_RANGE,
} from "./mixer-state";

const SOUNDS = [
  { id: "white-noise", label: "White noise", kind: "noise", color: "white" },
  { id: "tone", label: "Pure tone", kind: "tone" },
];

describe("createInitialState", () => {
  it("starts paused with every sound off; noise sounds start unfiltered", () => {
    const state = createInitialState(SOUNDS);

    expect(state.playing).toBe(false);
    expect(state.masterBalance).toBe(0);
    expect(state.sounds["white-noise"]).toEqual({
      enabled: false,
      steady: false,
      volume: 0.5,
      balance: 0,
      frequency: DEFAULT_FREQUENCY,
      filter: "none",
      width: "medium",
      tone: 0,
    });
    expect(state.sounds.tone).toEqual({
      enabled: false,
      steady: false,
      volume: 0.33, // lower than the rest: a pure tone is hotter
      balance: 0,
      frequency: DEFAULT_FREQUENCY,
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

  it("starts with a sound at the given volume only when no volume was set before", () => {
    const start = { type: "startWith", id: "white-noise", volume: 0.8 };
    const started = (state) => mixerReducer(state, start).sounds["white-noise"];

    expect(started(initial)).toMatchObject({ enabled: true, volume: 0.8 });
    const set = { type: "setSoundVolume", id: "white-noise", volume: 0.2 };
    expect(started(mixerReducer(initial, set))).toMatchObject({ enabled: true, volume: 0.2 });
    const louder = mixerReducer(initial, { type: "setMasterVolume", volume: 1 });
    expect(started(louder)).toMatchObject({ enabled: true, volume: 0.5 });
  });

  it("clamps volumes to 0–1", () => {
    expect(mixerReducer(initial, { type: "setMasterVolume", volume: 1.5 }).masterVolume).toBe(1);
    expect(
      mixerReducer(initial, { type: "setSoundVolume", id: "white-noise", volume: -1 }).sounds[
        "white-noise"
      ].volume,
    ).toBe(0);
  });

  it("sets and clamps balance to −1–1", () => {
    expect(mixerReducer(initial, { type: "setMasterBalance", balance: -0.3 }).masterBalance).toBe(
      -0.3,
    );
    expect(
      mixerReducer(initial, { type: "setSoundBalance", id: "tone", balance: 4 }).sounds.tone
        .balance,
    ).toBe(1);
  });

  it("clamps tone frequency to the control's range", () => {
    const state = mixerReducer(initial, { type: "setSoundFrequency", id: "tone", frequency: 1 });

    expect(state.sounds.tone.frequency).toBe(FREQUENCY_RANGE.min);
  });

  it("sets a noise sound's filter", () => {
    const state = mixerReducer(initial, {
      type: "setSoundFilter",
      id: "white-noise",
      filter: "notch",
    });

    expect(state.sounds["white-noise"].filter).toBe("notch");
  });

  it("rejects unknown filters and filters on tones", () => {
    expect(() =>
      mixerReducer(initial, { type: "setSoundFilter", id: "white-noise", filter: "lowpass" }),
    ).toThrow(/Unknown filter type/);
    expect(() =>
      mixerReducer(initial, { type: "setSoundFilter", id: "tone", filter: "notch" }),
    ).toThrow(/has no filter/);
  });

  it("rejects unknown filter widths, inherited names included", () => {
    expect(() =>
      mixerReducer(initial, { type: "setSoundWidth", id: "white-noise", width: "toString" }),
    ).toThrow(/Unknown filter width/);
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

describe("Claude's corner actions", () => {
  it("notches every sound that is on and has a filter, leaving the tone alone", () => {
    let state = createInitialState();
    state = mixerReducer(state, { type: "toggleSound", id: "pink-noise" });
    state = mixerReducer(state, { type: "toggleSound", id: "tone" });

    state = mixerReducer(state, { type: "notchOthersAt", frequency: 6000 });

    expect(state.sounds["pink-noise"]).toMatchObject({ filter: "notch", frequency: 6000 });
    expect(state.sounds.tone.frequency).toBe(1000);
    expect(state.sounds["white-noise"].filter).toBe("none");
  });

  it("loads a mix without changing playback, master volume, or master balance", () => {
    let playing = mixerReducer(createInitialState(), { type: "play" });
    playing = mixerReducer(playing, { type: "setMasterVolume", volume: 0.3 });
    playing = mixerReducer(playing, { type: "setMasterBalance", balance: -0.5 });
    const { playing: _playing, ...mix } = createInitialState();
    Object.assign(mix, { masterVolume: 1, masterBalance: 0.8, drift: true });

    const state = mixerReducer(playing, { type: "loadMix", mix });

    expect(state.playing).toBe(true);
    expect(state.masterVolume).toBe(0.3);
    expect(state.masterBalance).toBe(-0.5);
    expect(state.drift).toBe(true);
  });
});
