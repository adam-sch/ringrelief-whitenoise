import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FILTER_SWITCH_MS } from "../constants";
import { FakeAudioContext } from "../testing/fake-audio-context";
import { createFilterStage } from "./filter";

describe("createFilterStage", () => {
  let context;

  beforeEach(() => {
    vi.useFakeTimers();
    context = new FakeAudioContext();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with its filter connected, at full level", () => {
    const stage = createFilterStage(context, { type: "notch", frequency: 4000 });

    expect(stage.input.isConnectedTo(context.filters[0])).toBe(true);
    expect(stage.output.gain.setTargetAtTime).not.toHaveBeenCalled();
    expect(stage.output.gain.value).toBe(1);
  });

  it("fades out before it switches the filter, then fades back in", () => {
    const stage = createFilterStage(context, { type: "bandpass", frequency: 4000 });
    const [filter] = context.filters;

    stage.setFilter({ type: "none" });

    // Still the old filter while the level comes down.
    expect(stage.output.gain.value).toBe(0);
    vi.advanceTimersByTime(FILTER_SWITCH_MS - 1);
    expect(stage.input.isConnectedTo(filter)).toBe(true);
    expect(stage.input.isConnectedTo(stage.output)).toBe(false);

    vi.advanceTimersByTime(1);
    expect(stage.input.isConnectedTo(filter)).toBe(false);
    expect(stage.input.isConnectedTo(stage.output)).toBe(true);
    expect(stage.output.gain.value).toBe(1);
  });

  it("settles on the last choice after rapid switches", () => {
    const stage = createFilterStage(context, { type: "none", frequency: 4000 });
    const [filter] = context.filters;

    stage.setFilter({ type: "bandpass" });
    vi.advanceTimersByTime(FILTER_SWITCH_MS / 2);
    stage.setFilter({ type: "none" });
    stage.setFilter({ type: "notch" });
    vi.advanceTimersByTime(FILTER_SWITCH_MS);

    expect(filter.type).toBe("notch");
    expect(stage.input.isConnectedTo(filter)).toBe(true);
    expect(stage.output.gain.value).toBe(1);
  });

  it("comes back to full level when switched away and back during the fade-out", () => {
    const stage = createFilterStage(context, { type: "none", frequency: 4000 });

    stage.setFilter({ type: "bandpass" });
    stage.setFilter({ type: "none" });
    vi.advanceTimersByTime(FILTER_SWITCH_MS);

    expect(stage.input.isConnectedTo(stage.output)).toBe(true);
    expect(stage.output.gain.value).toBe(1);
  });

  it("stays released when disconnected during a switch", () => {
    const stage = createFilterStage(context, { type: "none", frequency: 4000 });

    stage.setFilter({ type: "notch" });
    stage.disconnect();
    vi.advanceTimersByTime(FILTER_SWITCH_MS);

    expect(stage.input.connections.size).toBe(0);
  });
});
