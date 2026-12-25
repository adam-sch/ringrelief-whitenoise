import { describe, expect, it, vi } from "vitest";
import { describeHeld, describeTimer, hasFacet, MASTER, readFacet, writeFacet } from "./facets";
import { createInitialState, mixerReducer } from "./mixer-state";
import { hzToCents } from "./scales";

describe("facets", () => {
  const initial = createInitialState();
  const state = mixerReducer(initial, { type: "setSoundVolume", id: "brown-noise", volume: 0.345 });

  it("reads settings in the scale's units, without floating-point residue", () => {
    expect(readFacet(state, "brown-noise", "level")).toBe(34.5);
    expect(readFacet(state, "tone", "frequency")).toBeCloseTo(3600, 6); // 1 kHz, 3 octaves up
    expect(readFacet(state, MASTER, "level")).toBe(50);
  });

  it.each([
    ["level", 40, "setSoundVolume", 0.4],
    ["balance", -25, "setSoundBalance", -0.25],
    ["tone", 30, "setSoundTone", 0.3],
    ["shift", -3, "setSoundShift", -3],
  ])("writes %s back as a setting", (facet, value, method, setting) => {
    const mixer = { [method]: vi.fn() };
    writeFacet(/** @type {any} */ (mixer), "rain", facet, value);
    expect(mixer[method]).toHaveBeenCalledWith("rain", setting);
  });

  it("writes pitch in Hz", () => {
    const mixer = { setSoundFrequency: vi.fn() };
    writeFacet(/** @type {any} */ (mixer), "tone", "frequency", hzToCents(6000));
    expect(mixer.setSoundFrequency.mock.calls[0][1]).toBeCloseTo(6000, 6);
  });

  it("offers a filter frequency only while the filter is on", () => {
    const held = { id: "brown-noise", facet: /** @type {const} */ ("frequency") };
    expect(hasFacet(initial, held)).toBe(false);
    const filtered = mixerReducer(initial, {
      type: "setSoundFilter",
      id: held.id,
      filter: "notch",
    });
    expect(hasFacet(filtered, held)).toBe(true);
    expect(hasFacet(initial, { id: "tone", facet: "frequency" })).toBe(true);
    expect(hasFacet(initial, { id: "brown-noise", facet: "shift" })).toBe(false);
  });

  it("describes the sleep timer like any other value", () => {
    expect(describeTimer(90)).toMatchObject({ name: "Stop after", value: 90, max: 720, on: true });
  });

  it("names a bar after its sound, and the others in a sheet after what they set", () => {
    const name = (id, facet) => describeHeld(state, { id, facet }, null).name;
    expect(name("tone", "level")).toBe("Pure tone");
    expect(name("tone", "frequency")).toBe("Pitch");
    expect(name("brown-noise", "frequency")).toBe("Filter");
    expect(name(MASTER, "balance")).toBe("Balance");
  });

  it("names what is in hand, and ends the master volume at the limit", () => {
    expect(describeHeld(state, { id: "brown-noise", facet: "level" }, null)).toMatchObject({
      title: "Brown noise",
      label: "Brown noise level",
      value: 34.5,
      max: 100,
    });
    expect(describeHeld(state, { id: "tone", facet: "frequency" }, null).title).toBe(
      "Pure tone pitch",
    );
    expect(describeHeld(state, { id: MASTER, facet: "level" }, 0.4)).toMatchObject({
      max: 40,
      value: 40,
    });
  });
});
