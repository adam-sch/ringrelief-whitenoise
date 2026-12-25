import { describe, expect, it } from "vitest";
import { centsToHz, hzToCents, PITCH_CENTS, SCALES, snapToScale } from "./scales";

describe("SCALES", () => {
  it("puts values into words", () => {
    expect(SCALES.level.text(4.2)).toBe("4.2%");
    expect(SCALES.level.text(46)).toBe("46.0%");
    expect(SCALES.balance.text(0)).toBe("Center");
    expect(SCALES.balance.text(-12.5)).toBe("12.5% left");
    expect(SCALES.balance.text(20)).toBe("20% right");
    expect(SCALES.tone.text(40)).toBe("40% brighter");
    expect(SCALES.shift.text(0)).toBe("Original");
    expect(SCALES.shift.text(1)).toBe("+1 semitone");
    expect(SCALES.shift.text(-3)).toBe("−3 semitones");
    expect(SCALES.frequency.text(hzToCents(6000))).toBe("6000 Hz");
    expect(SCALES.frequency.text(hzToCents(250.5))).toBe("250.5 Hz");
  });

  it("marks tenths and labels whole percentages, within the scale", () => {
    const ticks = SCALES.level.ticks(-2, 1);
    expect(ticks).toHaveLength(11);
    expect(ticks.filter(({ label }) => label).map(({ label }) => label)).toEqual(["0%", "1%"]);
    expect(ticks[5].size).toBe(1);
  });

  it("leaves out marks that would run into each other when seen from afar", () => {
    const at = (px) => SCALES.level.ticks(40, 50, { at: 45, px }).length;
    expect(at(80)).toBe(101);
    expect(at(10)).toBe(21);
    expect(at(4)).toBe(11);
  });

  it.each(Object.entries(SCALES))("marks the whole range of %s, from end to end", (_, scale) => {
    const named = scale.whole.filter(({ label }) => label);
    expect(named.length).toBeGreaterThan(3);
    const all = scale.whole.map(({ at }) => at);
    expect(Math.min(...all)).toBeCloseTo(scale.min === 0 && scale.max > 8000 ? 0 : scale.min, 6);
    expect(Math.max(...all)).toBeCloseTo(scale.max, 6);
  });

  it.each([130, 1000, 6000, 15_000])("labels round frequencies around %i Hz", (hz) => {
    const middle = hzToCents(hz);
    const reach = 206 / SCALES.frequency.px;
    const labelled = SCALES.frequency
      .ticks(middle - reach, middle + reach)
      .filter(({ label }) => label);

    expect(labelled.length).toBeGreaterThanOrEqual(2);
    expect(labelled.length).toBeLessThanOrEqual(8);
    for (const { at, label } of labelled) {
      expect(centsToHz(at)).toBeCloseTo(Number(label), 1);
      expect(at).toBeGreaterThanOrEqual(-1e-6);
      expect(at).toBeLessThanOrEqual(PITCH_CENTS + 1e-6);
    }
  });
});

describe("snapToScale", () => {
  it("ends on a step", () => {
    expect(snapToScale(SCALES.level, 34.5123, 46)).toBe(34.5);
    expect(snapToScale(SCALES.balance, 0.2, 10)).toBe(0);
    expect(snapToScale(SCALES.level, 120, 46)).toBe(100);
  });

  it("counts pitch steps from the pitch before, so going back is exact", () => {
    const from = hzToCents(6001);
    expect(snapToScale(SCALES.frequency, from + 0.3, from)).toBeCloseTo(from, 5);
    expect(snapToScale(SCALES.frequency, from + 0.8, from)).toBeCloseTo(from + 1, 5);
  });
});
