import { beforeEach, describe, expect, it } from "vitest";
import { loadVolumeCap, storeVolumeCap, VOLUME_CAP_KEY } from "./volume-cap";

describe("volume cap storage", () => {
  beforeEach(() => localStorage.clear());

  it("is off until one is stored, and off again once removed", () => {
    expect(loadVolumeCap()).toBeNull();

    storeVolumeCap(0.4);
    expect(loadVolumeCap()).toBe(0.4);

    storeVolumeCap(null);
    expect(loadVolumeCap()).toBeNull();

    storeVolumeCap(0.6);
    expect(loadVolumeCap()).toBe(0.6);
    expect(Object.keys(localStorage)).toEqual([VOLUME_CAP_KEY]); // nothing set aside
  });

  it("ignores anything that isn't a volume above zero", () => {
    for (const saved of ["{not json", "0", "1.5", "-1", '"0.5"', "null"]) {
      localStorage.setItem(VOLUME_CAP_KEY, saved);
      expect(loadVolumeCap()).toBeNull();
    }
  });

  it("works without storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadVolumeCap(blocked)).toBeNull();
    expect(() => storeVolumeCap(0.5, blocked)).not.toThrow();
  });
});
