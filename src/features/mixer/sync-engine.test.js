import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FADE_DURATION_MS, FILTER_SWITCH_MS } from "@/lib/audio/constants";
import { createAudioEngine } from "@/lib/audio/engine";
import { FakeAudioContext, FakeAudioWorkletNode } from "@/lib/audio/testing/fake-audio-context";
import { createInitialState, mixerReducer } from "./mixer-state";
import { syncEngine } from "./sync-engine";

describe("syncEngine", () => {
  let context;
  let engine;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal("AudioWorkletNode", FakeAudioWorkletNode);
    context = new FakeAudioContext();
    engine = createAudioEngine({ createContext: () => context });
    await engine.init();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const apply = (state, ...actions) => actions.reduce(mixerReducer, state);

  it("adds channels for enabled sounds only", () => {
    const state = apply(createInitialState(), { type: "toggleSound", id: "pink-noise" });

    syncEngine(engine, state);

    expect(engine.hasChannel("pink-noise")).toBe(true);
    expect(engine.hasChannel("white-noise")).toBe(false);
    expect(context.workletNodes[0].options.processorOptions).toEqual({ color: "pink" });
  });

  it("removes channels for sounds that were turned off", () => {
    const on = apply(createInitialState(), { type: "toggleSound", id: "pink-noise" });
    syncEngine(engine, on);

    syncEngine(engine, apply(on, { type: "toggleSound", id: "pink-noise" }));
    vi.advanceTimersByTime(FADE_DURATION_MS);

    expect(engine.hasChannel("pink-noise")).toBe(false);
  });

  it("tells the engine whether a new sound joins the others or replaces one", () => {
    const pink = apply(createInitialState(), { type: "toggleSound", id: "pink-noise" });
    syncEngine(engine, pink);
    const addChannel = vi.spyOn(engine, "addChannel");

    const both = apply(pink, { type: "toggleSound", id: "white-noise" });
    syncEngine(engine, both);
    expect(addChannel).toHaveBeenLastCalledWith("white-noise", expect.anything(), {
      replaces: false,
    });

    const brown = apply(
      both,
      { type: "toggleSound", id: "white-noise" },
      { type: "toggleSound", id: "brown-noise" },
    );
    syncEngine(engine, brown);
    expect(addChannel).toHaveBeenLastCalledWith("brown-noise", expect.anything(), {
      replaces: true,
    });
  });

  it("passes tone frequency through, on creation and on change", () => {
    const on = apply(createInitialState(), { type: "toggleSound", id: "tone" });
    syncEngine(engine, on);
    const [oscillator] = context.oscillators;
    expect(oscillator.frequency.value).toBe(1000);

    syncEngine(engine, apply(on, { type: "setSoundFrequency", id: "tone", frequency: 6000 }));

    expect(oscillator.frequency.value).toBe(6000);
  });

  it("applies the noise filter on creation and on change", () => {
    const on = apply(
      createInitialState(),
      { type: "toggleSound", id: "white-noise" },
      { type: "setSoundFilter", id: "white-noise", filter: "bandpass" },
      { type: "setSoundFrequency", id: "white-noise", frequency: 4000 },
    );
    syncEngine(engine, on);
    const [filter] = context.filters;
    // The generator feeds the filter stage's input, which routes to the filter.
    const [stageInput] = context.workletNodes[0].connections;
    expect(stageInput.isConnectedTo(filter)).toBe(true);
    expect(filter.type).toBe("bandpass");
    expect(filter.frequency.value).toBe(4000);

    syncEngine(engine, apply(on, { type: "setSoundFilter", id: "white-noise", filter: "notch" }));
    vi.advanceTimersByTime(FILTER_SWITCH_MS);
    expect(filter.type).toBe("notch");

    syncEngine(engine, apply(on, { type: "setSoundFilter", id: "white-noise", filter: "none" }));
    vi.advanceTimersByTime(FILTER_SWITCH_MS);
    expect(stageInput.isConnectedTo(filter)).toBe(false);
  });

  it("applies balance per sound and to the master", () => {
    const on = apply(
      createInitialState(),
      { type: "toggleSound", id: "tone" },
      { type: "setSoundBalance", id: "tone", balance: -0.5 },
      { type: "setMasterBalance", balance: 0.25 },
    );
    const setChannelBalance = vi.spyOn(engine, "setChannelBalance");
    const setMasterBalance = vi.spyOn(engine, "setMasterBalance");
    syncEngine(engine, on);

    expect(setMasterBalance).toHaveBeenLastCalledWith(0.25);
    // A new channel gets its balance at creation: tone balance stage is the last one.
    const sideGain = (output) =>
      context.splitters.at(-1).routes.find((route) => route.output === output).destination;
    expect(sideGain(1).gain.value).toBe(0.5);

    syncEngine(engine, apply(on, { type: "setSoundBalance", id: "tone", balance: 0 }));
    expect(setChannelBalance).toHaveBeenLastCalledWith("tone", 0);
  });

  it("starts and pauses playback", async () => {
    const playing = apply(createInitialState(), { type: "play" });

    await syncEngine(engine, playing);
    expect(engine.isPlaying).toBe(true);

    syncEngine(engine, apply(playing, { type: "pause" }));
    expect(engine.isPlaying).toBe(false);
  });

  it("pauses a start that hasn't finished, and doesn't start it twice", async () => {
    const playing = apply(createInitialState(), { type: "play" });
    const started = syncEngine(engine, playing);
    syncEngine(engine, apply(playing, { type: "setMasterVolume", volume: 0.4 }));
    expect(context.resume).toHaveBeenCalledTimes(1);

    syncEngine(engine, apply(playing, { type: "pause" }));
    await started;

    expect(engine.isPlaying).toBe(false);
  });

  it("adds recordings by URL and applies their filter", async () => {
    const sounds = [{ id: "rain", label: "Rain", kind: "recording", url: "/sounds/rain.ogg" }];
    const fetchArrayBuffer = vi.fn(async () => new ArrayBuffer(8));
    engine = createAudioEngine({ createContext: () => context, fetchArrayBuffer });
    await engine.init();

    const on = apply(createInitialState(sounds), { type: "toggleSound", id: "rain" });
    syncEngine(engine, on, sounds);
    expect(fetchArrayBuffer).toHaveBeenCalledWith("/sounds/rain.ogg");

    syncEngine(
      engine,
      apply(
        on,
        { type: "setSoundFilter", id: "rain", filter: "notch" },
        { type: "setSoundFrequency", id: "rain", frequency: 6000 },
      ),
      sounds,
    );
    vi.advanceTimersByTime(FILTER_SWITCH_MS);

    const filter = context.filters.find((node) => !node.type.endsWith("shelf"));
    expect(filter.type).toBe("notch");
    expect(filter.frequency.value).toBe(6000);
  });

  it("retries a failed recording on the next Play, not on every change", async () => {
    const sounds = [{ id: "rain", label: "Rain", kind: "recording", url: "/sounds/rain.ogg" }];
    const fetchArrayBuffer = vi.fn(async () => Promise.reject(new Error("offline")));
    engine = createAudioEngine({ createContext: () => context, fetchArrayBuffer });
    await engine.init();
    const playing = apply(
      createInitialState(sounds),
      { type: "toggleSound", id: "rain" },
      { type: "play" },
    );
    await syncEngine(engine, playing, sounds);
    await vi.advanceTimersByTimeAsync(0);

    syncEngine(engine, apply(playing, { type: "setMasterVolume", volume: 0.4 }), sounds);
    const paused = apply(playing, { type: "pause" });
    syncEngine(engine, paused, sounds);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(1);

    await syncEngine(engine, apply(paused, { type: "play" }), sounds);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(2);
  });

  it("passes a recording's own level trim from the catalog, if it has one", () => {
    const recording = { label: "Rain", kind: "recording", url: "/sounds/rain.ogg" };
    const sounds = [
      { ...recording, id: "loud", gainDb: -7.5 },
      { ...recording, id: "plain" },
    ];
    const addChannel = vi.spyOn(engine, "addChannel").mockImplementation(() => {});
    const on = apply(
      createInitialState(sounds),
      { type: "toggleSound", id: "loud" },
      { type: "toggleSound", id: "plain" },
    );

    syncEngine(engine, on, sounds);

    expect(addChannel.mock.calls[0].slice(0, 2)).toEqual([
      "loud",
      expect.objectContaining({ gainDb: -7.5 }),
    ]);
    expect(addChannel.mock.calls[1][1].gainDb).toBeUndefined();
  });

  it("applies tone and pitch shift to a playing recording", async () => {
    const sounds = [{ id: "rain", label: "Rain", kind: "recording", url: "/sounds/rain.ogg" }];
    engine = createAudioEngine({
      createContext: () => context,
      fetchArrayBuffer: async () => new ArrayBuffer(8),
    });
    await engine.init();
    const on = apply(createInitialState(sounds), { type: "toggleSound", id: "rain" });
    syncEngine(engine, on, sounds);
    await vi.waitFor(() => expect(context.bufferSources).toHaveLength(1));

    syncEngine(
      engine,
      apply(
        on,
        { type: "setSoundTone", id: "rain", tone: 1 },
        { type: "setSoundShift", id: "rain", shift: 12 },
      ),
      sounds,
    );

    const high = context.filters.find((node) => node.type === "highshelf");
    expect(high.gain.value).toBe(8);
    expect(context.bufferSources[0].playbackRate.value).toBe(2);
  });

  it("is idempotent", () => {
    const state = apply(createInitialState(), { type: "toggleSound", id: "white-noise" });

    syncEngine(engine, state);
    syncEngine(engine, state);

    expect(context.workletNodes).toHaveLength(1);
  });
});
