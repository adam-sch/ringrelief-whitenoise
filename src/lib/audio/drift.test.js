import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDrift } from "./drift";
import { FakeAudioContext } from "./testing/fake-audio-context";

describe("createDrift", () => {
  let context;
  let levels;
  let targets;
  let random;
  let drift;

  beforeEach(() => {
    vi.useFakeTimers();
    context = new FakeAudioContext();
    levels = [context.createGain().gain, context.createGain().gain];
    random = vi.fn(() => 0.5);
    targets = levels.map((level) => ({
      level,
      steady: false,
      side: 0,
      setSide: vi.fn(function (side) {
        this.side = side;
      }),
    }));
    drift = createDrift({ getContext: () => context, getTargets: () => targets, random });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // The numbers are written out, not taken from the constants: this is how drift sounds.
  it("moves each level on its own every 8 s, between −4 and +1 dB, over 4 s", () => {
    random.mockReturnValueOnce(0).mockReturnValueOnce(1);
    drift.setPlaying(true);
    drift.setEnabled(true);

    vi.advanceTimersByTime(7999);
    expect(levels[0].setTargetAtTime).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(levels[0].setTargetAtTime.mock.calls).toEqual([[10 ** (-4 / 20), 0, 4]]);
    expect(levels[1].setTargetAtTime.mock.calls).toEqual([[10 ** (1 / 20), 0, 4]]);

    vi.advanceTimersByTime(16_000);
    expect(levels[0].setTargetAtTime).toHaveBeenCalledTimes(3);
    expect(levels[0].value).toBeCloseTo(10 ** (-1.5 / 20));
    expect(targets[0].setSide).not.toHaveBeenCalled();
  });

  it("stands still while paused and carries on when playing again", () => {
    drift.setEnabled(true);
    vi.advanceTimersByTime(24_000);
    expect(levels[0].setTargetAtTime).not.toHaveBeenCalled();

    drift.setPlaying(true);
    vi.advanceTimersByTime(8000);
    expect(levels[0].setTargetAtTime).toHaveBeenCalledTimes(1);

    drift.setPlaying(false);
    vi.advanceTimersByTime(24_000);
    expect(levels[0].setTargetAtTime).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    drift.setPlaying(true);
    vi.advanceTimersByTime(8000);
    expect(levels[0].setTargetAtTime).toHaveBeenCalledTimes(2);
  });

  it("returns every level to unity when turned off, playing or paused", () => {
    drift.setPlaying(true);
    drift.setEnabled(true);
    vi.advanceTimersByTime(8000);
    drift.setPlaying(false);

    drift.setEnabled(false);

    expect(levels.map((level) => level.value)).toEqual([1, 1]);
    expect(levels[0].setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 1);
  });

  describe("shaped", () => {
    beforeEach(() => {
      drift.setPlaying(true);
      drift.setEnabled(true);
    });

    it("moves further and less often, but never further up", () => {
      drift.setShape({ depth: 2, seconds: 20, sides: 0 });
      random.mockReturnValueOnce(0).mockReturnValueOnce(1);

      vi.advanceTimersByTime(19_999);
      expect(levels[0].setTargetAtTime).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);

      expect(levels[0].setTargetAtTime.mock.calls).toEqual([[10 ** (-8 / 20), 0, 10]]);
      expect(levels[1].setTargetAtTime.mock.calls).toEqual([[10 ** (1 / 20), 0, 10]]);
    });

    it("keeps its rhythm when the same shape is set again", () => {
      vi.advanceTimersByTime(7000);
      drift.setShape({ depth: 1, seconds: 8, sides: 0 });
      vi.advanceTimersByTime(1000);
      expect(levels[0].setTargetAtTime).toHaveBeenCalledTimes(1);
    });

    it("also wanders side to side, and comes back to the middle when that is turned off", () => {
      drift.setShape({ depth: 1, seconds: 8, sides: 0.4 });
      random.mockReturnValueOnce(0.5).mockReturnValueOnce(0); // level, then side
      vi.advanceTimersByTime(8000);
      expect(targets[0].setSide).toHaveBeenLastCalledWith(-0.4, 4);

      drift.setShape({ depth: 1, seconds: 8, sides: 0 });
      expect(targets[0].setSide).toHaveBeenLastCalledWith(0, 1);
    });

    it("leaves steady sounds alone", () => {
      targets[0].steady = true;
      vi.advanceTimersByTime(8000);
      expect(levels[0].setTargetAtTime).not.toHaveBeenCalled();
      expect(levels[1].setTargetAtTime).toHaveBeenCalledTimes(1);
    });
  });
});
