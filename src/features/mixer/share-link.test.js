import { describe, expect, it } from "vitest";
import { createInitialState, mixerReducer } from "./mixer-state";
import { toMix } from "./mixer-storage";
import { decodeMixFragment, encodeMixFragment } from "./share-link";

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
    expect(decodeMixFragment(hash)).toEqual(mix);
  });

  it("leaves out sounds that are off, even when their settings were changed", () => {
    let state = createInitialState();
    state = mixerReducer(state, { type: "toggleSound", id: "pink-noise" });
    const onlyPink = encodeMixFragment(toMix(state));
    state = mixerReducer(state, { type: "setSoundVolume", id: "tone", volume: 0.9 });

    expect(encodeMixFragment(toMix(state))).toBe(onlyPink);
    expect(decodeMixFragment(onlyPink).sounds["pink-noise"].enabled).toBe(true);
  });

  it("ignores fragments that aren't mixes or don't decode", () => {
    expect(decodeMixFragment("")).toBeNull();
    expect(decodeMixFragment("#credits")).toBeNull();
    expect(decodeMixFragment("#mix=%%%")).toBeNull();
  });
});
