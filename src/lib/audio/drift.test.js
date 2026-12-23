import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDrift } from "./drift";
import { FakeAudioContext } from "./testing/fake-audio-context";

describe("createDrift", () => {
  let context;
  let levels;
  let random;
  let drift;

  beforeEach(() => {
    vi.useFakeTimers();
    context = new FakeAudioContext();
    levels = [context.createGain().gain, context.createGain().gain];
    random = vi.fn(() => 0.5);
    drift = createDrift({ getContext: () => context, getLevels: () => levels, random });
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
});
