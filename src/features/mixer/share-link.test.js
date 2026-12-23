import { describe, expect, it } from "vitest";
import { createInitialState, mixerReducer } from "./mixer-state";
import { parseMix, toMix } from "./mixer-storage";
import { decodeMixFragment, encodeMixFragment, isMixFragment } from "./share-link";

describe("share links", () => {
  it("round-trips a mix through a URL fragment", () => {
    let state = createInitialState();
    state = mixerReducer(state, { type: "toggleSound", id: "pink-noise" });
    state = mixerReducer(state, { type: "setSoundVolume", id: "pink-noise", volume: 0.8 });
    state = mixerReducer(state, { type: "setMasterBalance", balance: -0.2 });
    state = mixerReducer(state, { type: "setDrift", drift: true });
    const mix = toMix(state);

    const hash = encodeMixFragment(mix);

    expect(hash).toMatch(/^#mix=[A-Za-z0-9_-]+$/);
    expect(hash.length).toBeLessThan(200);
    expect(parseMix(decodeMixFragment(hash))).toEqual(mix);
  });

  it("carries a shaped drift", () => {
    const shape = { depth: 1.5, seconds: 20, sides: 0.3 };
    const state = mixerReducer(createInitialState(), { type: "setDriftShape", shape });
    expect(parseMix(decodeMixFragment(encodeMixFragment(toMix(state)))).driftShape).toEqual(shape);
  });

  it("leaves out sounds that are off, even when their settings were changed", () => {
    let state = createInitialState();
    state = mixerReducer(state, { type: "toggleSound", id: "pink-noise" });
    const onlyPink = encodeMixFragment(toMix(state));
    state = mixerReducer(state, { type: "setSoundVolume", id: "tone", volume: 0.9 });

    expect(encodeMixFragment(toMix(state))).toBe(onlyPink);
    expect(decodeMixFragment(onlyPink).sounds["pink-noise"].enabled).toBe(true);
  });

  it("plays links from before volumes were always included at the volume they had", () => {
    const old = { masterVolume: 0.5, sounds: { tone: { enabled: true } } };
    expect(decodeMixFragment(`#mix=${btoa(JSON.stringify(old))}`).sounds.tone.volume).toBe(0.5);
  });

  it("always says the volume, so a changed default can't change what a link plays", () => {
    const state = mixerReducer(createInitialState(), { type: "toggleSound", id: "tone" });
    const data = JSON.parse(atob(encodeMixFragment(toMix(state)).slice("#mix=".length)));
    expect(data.sounds.tone.volume).toBe(state.sounds.tone.volume);
  });

  it("ignores fragments that aren't mixes or don't decode", () => {
    expect(decodeMixFragment("")).toBeNull();
    expect(decodeMixFragment("#credits")).toBeNull();
    expect(decodeMixFragment("#mix=%%%")).toBeNull();
    for (const data of [null, 7, "text", [], {}, { sounds: [] }]) {
      expect(decodeMixFragment(`#mix=${btoa(JSON.stringify(data))}`)).toBeNull();
    }
  });

  it("tells a damaged mix link from other fragments", () => {
    expect(isMixFragment("#mix=%%%")).toBe(true);
    expect(isMixFragment("#credits")).toBe(false);
  });
});
