import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FADE_DURATION_MS,
  FILTER_SWITCH_MS,
  NOISE_PROCESSOR_NAME,
  NOISE_WORKLET_URL,
} from "./constants";
import { createAudioEngine } from "./engine";
import {
  FakeAudioContext,
  FakeAudioWorkletNode,
  FakeMediaElement,
  withMediaStream,
} from "./testing/fake-audio-context";

describe("createAudioEngine", () => {
  /** @type {FakeAudioContext} */
  let context;
  /** @type {ReturnType<typeof createAudioEngine>} */
  let engine;

  /** Gains that feed a balance stage: the master gain and each channel's gain. */
  const feedsBalance = (gain) =>
    [...gain.connections].some((node) =>
      context.splitters.some((splitter) => node.isConnectedTo(splitter)),
    );
  // init creates the master gain first, then the sleep fade that feeds the master balance.
  const masterGain = () => context.gains[0];
  const sleepFadeGain = () => context.gains[1];
  /** The gain after the limiter: the last node before the output. */
  const limiterTrim = () => [...context.compressors[0].connections][0];
  const lastChannelGain = () => context.gains.filter(feedsBalance).at(-1);
  /** The last channel's band-pass / notch filter (not one of its tone shelves). */
  const stageFilter = () => context.filters.filter((node) => !node.type.endsWith("shelf")).at(-1);
  const shelves = () => ({
    low: context.filters.filter((node) => node.type === "lowshelf").at(-1),
    high: context.filters.filter((node) => node.type === "highshelf").at(-1),
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("AudioWorkletNode", FakeAudioWorkletNode);
    context = new FakeAudioContext();
    engine = createAudioEngine({ createContext: () => context });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("init", () => {
    it("loads the noise worklet and creates a silent master gain", async () => {
      await engine.init();

      expect(context.audioWorklet.addModule).toHaveBeenCalledWith(NOISE_WORKLET_URL);
      expect(masterGain().gain.value).toBe(0);
      expect(engine.isInitialized).toBe(true);
    });

    it("creates only one context when called repeatedly", async () => {
      const createContext = vi.fn(() => context);
      engine = createAudioEngine({ createContext });

      await Promise.all([engine.init(), engine.init()]);
      await engine.init();

      expect(createContext).toHaveBeenCalledTimes(1);
    });

    it("closes the context and allows a retry when the worklet fails to load", async () => {
      context.audioWorklet.addModule.mockRejectedValueOnce(new Error("network"));

      await expect(engine.init()).rejects.toThrow("network");
      expect(context.close).toHaveBeenCalled();
      expect(engine.isInitialized).toBe(false);

      await engine.init();
      expect(engine.isInitialized).toBe(true);
    });

    it("says what is wrong on a page without https, where browsers have no worklets", async () => {
      context.audioWorklet = undefined;

      await expect(engine.init()).rejects.toThrow("https");
    });
  });

  it("requires init before use", () => {
    expect(() => engine.addChannel("white", { kind: "noise", color: "white", volume: 1 })).toThrow(
      /not initialized/,
    );
  });

  describe("play / pause", () => {
    beforeEach(() => engine.init());

    it("resumes the context and fades the master volume in", async () => {
      engine.setMasterVolume(0.5);
      await engine.play();

      expect(context.resume).toHaveBeenCalled();
      expect(masterGain().gain.value).toBeCloseTo(0.125);
      expect(engine.isPlaying).toBe(true);
    });

    it("fades out, then suspends the context once the fade is inaudible", async () => {
      await engine.play();
      engine.pause();

      expect(masterGain().gain.value).toBe(0);
      expect(engine.isPlaying).toBe(false);
      expect(context.suspend).not.toHaveBeenCalled();

      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(context.suspend).toHaveBeenCalled();
    });

    it("cancels the pending suspend when play is called during the fade-out", async () => {
      await engine.play();
      engine.pause();
      await engine.play();

      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(context.suspend).not.toHaveBeenCalled();
    });

    it("honours a pause pressed while playback is still starting", async () => {
      let resumed;
      context.resume.mockReturnValueOnce(new Promise((resolve) => (resumed = resolve)));

      const starting = engine.play();
      expect(engine.isPlayWanted).toBe(true);
      expect(engine.isPlaying).toBe(false);
      engine.pause();
      resumed();
      await starting;

      expect(engine.isPlaying).toBe(false);
      expect(engine.isPlayWanted).toBe(false);
      expect(masterGain().gain.value).toBe(0);
      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(context.suspend).toHaveBeenCalledTimes(1);
    });

    it("plays when play follows a pause during the same start", async () => {
      const starting = engine.play();
      engine.pause();
      engine.play();
      await starting;

      expect(engine.isPlaying).toBe(true);
      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(context.suspend).not.toHaveBeenCalled();
    });

    it("shares one start between simultaneous plays", async () => {
      const first = engine.play();
      const second = engine.play();
      expect(second).toBe(first);
      await first;

      await engine.play(); // already playing: nothing to do
      expect(context.resume).toHaveBeenCalledTimes(1);
    });

    it("nudges a start the browser is holding back when play is pressed again", async () => {
      let resumed;
      context.state = "suspended";
      context.resume.mockReturnValueOnce(new Promise((resolve) => (resumed = resolve)));
      const starting = engine.play();

      engine.play();
      expect(context.resume).toHaveBeenCalledTimes(2);

      resumed();
      await starting;
      expect(engine.isPlaying).toBe(true);
    });

    it("can be started again after a start fails", async () => {
      context.resume.mockRejectedValueOnce(new Error("not allowed"));
      await expect(engine.play()).rejects.toThrow("not allowed");
      expect(engine.isPlayWanted).toBe(false);

      await engine.play();
      expect(engine.isPlaying).toBe(true);
    });

    it("gives up quietly when disposed while starting", async () => {
      const starting = engine.play();
      await engine.dispose();
      await starting;

      expect(engine.isPlaying).toBe(false);
    });

    it("stores the master volume while paused without changing the output", async () => {
      engine.setMasterVolume(0.5);

      expect(masterGain().gain.value).toBe(0);
    });
  });

  describe("master volume", () => {
    beforeEach(() => engine.init());
    const masterRamps = () => masterGain().gain.setTargetAtTime.mock.calls;

    it("never applies more than the volume cap", async () => {
      engine.setVolumeCap(0.5);
      engine.setMasterVolume(1);
      await engine.play();
      expect(masterGain().gain.value).toBeCloseTo(0.125);

      engine.setMasterVolume(0.8);
      expect(masterGain().gain.value).toBeCloseTo(0.125);
      engine.setMasterVolume(0.2);
      expect(masterGain().gain.value).toBeCloseTo(0.008);
    });

    it("ramps down at once when the cap is lowered below the volume", async () => {
      engine.setMasterVolume(1);
      await engine.play();

      engine.setVolumeCap(0.5);

      expect(masterRamps().at(-1)).toEqual([0.125, 0, 0.02]);
      expect(masterGain().gain.setValueAtTime).not.toHaveBeenCalled();
    });

    it("comes up slowly when playback starts or the cap is lifted, but follows the slider", async () => {
      engine.setMasterVolume(1);
      engine.setVolumeCap(0.5);
      await engine.play();
      expect(masterRamps().at(-1)).toEqual([0.125, 0, 0.3]);

      engine.setVolumeCap(1);
      expect(masterRamps().at(-1)).toEqual([1, 0, 0.3]);

      engine.setMasterVolume(0.5);
      expect(masterRamps().at(-1)).toEqual([0.125, 0, 0.02]);
    });

    it("doesn't cut a slow rise short when the same volume is set again", async () => {
      engine.setMasterVolume(0.5);
      await engine.play();
      const ramps = masterRamps().length;

      engine.setMasterVolume(0.5); // every sync after a state change does this

      expect(masterRamps()).toHaveLength(ramps);
    });

    it("rejects an invalid cap", () => {
      expect(() => engine.setVolumeCap(Number.NaN)).toThrow(RangeError);
    });
  });

  describe("sleep fade", () => {
    beforeEach(() => engine.init());

    it("fades the output without changing the master volume", async () => {
      engine.setMasterVolume(0.5);
      await engine.play();

      engine.scheduleSleepFade(840, 60);

      // Scheduled on the audio clock, 14 minutes ahead.
      expect(sleepFadeGain().gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 840, 12);
      expect(masterGain().gain.value).toBeCloseTo(0.125);
    });

    it("glides back to full level when played again during a fade, without a jump", async () => {
      await engine.play();
      engine.scheduleSleepFade(0, 60);
      const { gain } = sleepFadeGain();
      gain.setValueAtTime.mockClear();
      gain.setTargetAtTime.mockClear();

      engine.pause();
      vi.advanceTimersByTime(FADE_DURATION_MS / 4); // the master is still audible
      await engine.play();

      expect(gain.setValueAtTime).not.toHaveBeenCalled();
      expect(gain.setTargetAtTime.mock.calls).toEqual([[1, 0, 0.075]]);
    });

    it("forgets the fade when paused while starting", async () => {
      const starting = engine.play();
      engine.scheduleSleepFade(300, 60);
      engine.pause();
      await starting;

      await engine.play();
      expect(sleepFadeGain().gain.value).toBe(1);
    });

    it("restores full level when cancelled or when playing again", async () => {
      await engine.play();
      engine.scheduleSleepFade(0, 60);
      engine.cancelSleepFade();
      expect(sleepFadeGain().gain.value).toBe(1);

      engine.scheduleSleepFade(0, 60);
      engine.pause();
      await engine.play();
      expect(sleepFadeGain().gain.value).toBe(1);
    });

    it("keeps a schedule made before playback starts", async () => {
      engine.scheduleSleepFade(300, 60);
      await engine.play();
      expect(sleepFadeGain().gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 300, 12);
    });
  });

  describe("interruptions", () => {
    const onInterruption = vi.fn();

    beforeEach(async () => {
      onInterruption.mockClear();
      engine = createAudioEngine({ createContext: () => context, onInterruption });
      await engine.init();
    });

    it("pauses and reports when the browser stops the audio during playback", async () => {
      await engine.play();

      context.simulateStateChange("interrupted");

      expect(engine.isPlaying).toBe(false);
      expect(masterGain().gain.value).toBe(0);
      expect(onInterruption).toHaveBeenCalledTimes(1);
    });

    it("ignores its own pause", async () => {
      await engine.play();
      engine.pause();
      vi.advanceTimersByTime(FADE_DURATION_MS);

      context.simulateStateChange("suspended");

      expect(onInterruption).not.toHaveBeenCalled();
    });

    it("plays again after an interruption", async () => {
      await engine.play();
      context.simulateStateChange("suspended");

      await engine.play();

      expect(context.resume).toHaveBeenCalledTimes(2);
      expect(engine.isPlaying).toBe(true);
      expect(masterGain().gain.value).toBeGreaterThan(0);
    });
  });

  describe("media element output", () => {
    /** @type {FakeMediaElement} */
    let element;
    const onInterruption = vi.fn();
    const onInterruptionEnd = vi.fn();

    beforeEach(async () => {
      onInterruption.mockClear();
      onInterruptionEnd.mockClear();
      element = new FakeMediaElement();
      withMediaStream(context);
      engine = createAudioEngine({
        createContext: () => context,
        createMediaElement: () => element,
        onInterruption,
        onInterruptionEnd,
      });
      await engine.init();
    });

    it("routes the master output into the element's stream", async () => {
      await engine.play();

      const [stream] = context.streamDestinations;
      expect(limiterTrim().isConnectedTo(stream)).toBe(true);
      expect(limiterTrim().isConnectedTo(context.destination)).toBe(false);
      expect(element.play).toHaveBeenCalled();
      expect(engine.hasMediaOutput).toBe(true);
    });

    it("pauses the element only after the fade-out", async () => {
      await engine.play();
      engine.pause();
      expect(element.pause).not.toHaveBeenCalled();

      vi.advanceTimersByTime(FADE_DURATION_MS);

      expect(element.pause).toHaveBeenCalled();
    });

    it("treats the OS pausing the element as an interruption", async () => {
      await engine.play();

      element.simulateExternalPause();

      expect(engine.isPlaying).toBe(false);
      expect(onInterruption).toHaveBeenCalledTimes(1);
    });

    it("fades to silence and suspends the context after an interruption", async () => {
      await engine.play();
      masterGain().gain.setTargetAtTime.mockClear();

      element.simulateExternalPause();

      expect(masterGain().gain.setTargetAtTime.mock.calls).toEqual([[0, 0, 0.075]]);
      expect(context.suspend).not.toHaveBeenCalled();
      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(context.suspend).toHaveBeenCalledTimes(1);
      expect(element.pause).not.toHaveBeenCalled(); // it is the OS that will resume it
    });

    it("reports when the OS starts the element again, and plays on request", async () => {
      await engine.play();
      element.simulateExternalPause();
      vi.advanceTimersByTime(FADE_DURATION_MS);

      element.simulateExternalPlay();
      expect(onInterruptionEnd).toHaveBeenCalledTimes(1);

      await engine.play();
      await Promise.resolve();
      expect(engine.isPlaying).toBe(true);
      expect(context.state).toBe("running");
      expect(onInterruptionEnd).toHaveBeenCalledTimes(1); // not for its own play()
    });

    it("stays paused if pause was called during the interruption", async () => {
      await engine.play();
      element.simulateExternalPause();
      engine.pause();

      element.simulateExternalPlay();

      expect(onInterruptionEnd).not.toHaveBeenCalled();
      expect(element.paused).toBe(true);
    });

    it("ignores the element starting when play was already requested", async () => {
      await engine.play();
      element.simulateExternalPause();

      const starting = engine.play(); // the lock-screen button's own handler
      element.simulateExternalPlay();
      await starting;

      expect(onInterruptionEnd).not.toHaveBeenCalled();
      expect(element.pause).not.toHaveBeenCalled(); // the two don't fight
      expect(engine.isPlaying).toBe(true);
    });

    it("treats an interruption while starting like any other", async () => {
      element.play.mockImplementationOnce(() => {
        queueMicrotask(() => element.simulateExternalPause());
        return new Promise((_, reject) =>
          setTimeout(() => reject(new DOMException("interrupted", "AbortError")), 1),
        );
      });

      const starting = engine.play();
      await vi.advanceTimersByTimeAsync(1);
      await starting;

      expect(onInterruption).toHaveBeenCalledTimes(1);
      expect(engine.isPlaying).toBe(false);
      expect(engine.hasMediaOutput).toBe(true);
    });

    it("honours a pause pressed while the element is still starting", async () => {
      const starting = engine.play();
      element.play.mockImplementationOnce(() => {
        element.paused = false;
        engine.pause();
        return Promise.reject(new DOMException("interrupted by pause()", "AbortError"));
      });
      await starting;

      expect(engine.isPlaying).toBe(false);
      expect(engine.hasMediaOutput).toBe(true); // not mistaken for a broken element
      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(element.paused).toBe(true);
    });

    it("falls back to direct output when the element won't play", async () => {
      element.play.mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"));
      vi.spyOn(console, "warn").mockImplementation(() => {});

      await engine.play();

      expect(engine.isPlaying).toBe(true);
      expect(engine.hasMediaOutput).toBe(false);
      // Still through the limiter, and only to the speakers.
      expect(context.mergers[0].isConnectedTo(context.compressors[0])).toBe(true);
      expect([...limiterTrim().connections]).toEqual([context.destination]);
    });
  });

  describe("channels", () => {
    beforeEach(() => engine.init());

    it("adds a noise channel routed through its own gain to the master", () => {
      engine.addChannel("pink", { kind: "noise", color: "pink", volume: 1 });

      const [generator] = context.workletNodes;
      expect(generator.name).toBe(NOISE_PROCESSOR_NAME);
      expect(generator.options.processorOptions).toEqual({ color: "pink" });
      // channel gain → channel balance → master gain
      expect(lastChannelGain()).not.toBe(masterGain());
      expect(context.mergers.at(-1).isConnectedTo(masterGain())).toBe(true);
      expect(lastChannelGain().gain.value).toBe(1);
      expect(engine.hasChannel("pink")).toBe(true);
    });

    it("rejects duplicate ids and unknown noise colors", () => {
      engine.addChannel("a", { kind: "noise", color: "white", volume: 1 });

      expect(() => engine.addChannel("a", { kind: "noise", color: "white", volume: 1 })).toThrow(
        /already exists/,
      );
      expect(() => engine.addChannel("b", { kind: "noise", color: "blue", volume: 1 })).toThrow(
        /Unknown noise color/,
      );
    });

    it("ramps channel volume on the perceptual curve", () => {
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      const gain = lastChannelGain().gain;

      engine.setChannelVolume("white", 0.5);

      expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0.125, 0, expect.any(Number));
    });

    it("does not hurry a sound that is still coming in when its volume is set again", async () => {
      await engine.play();
      engine.addChannel("white", { kind: "noise", color: "white", volume: 0.5 });
      const { setTargetAtTime } = lastChannelGain().gain;
      const before = setTargetAtTime.mock.calls.length;

      engine.setChannelVolume("white", 0.5);
      expect(setTargetAtTime).toHaveBeenCalledTimes(before);
      engine.setChannelVolume("white", 0.6);
      expect(setTargetAtTime).toHaveBeenCalledTimes(before + 1);
    });

    it("brings a sound in slowly when it joins others that are playing", async () => {
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      expect(lastChannelGain().gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.075);

      await engine.play();
      engine.addChannel("pink", { kind: "noise", color: "pink", volume: 1 });

      expect(lastChannelGain().gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.5);

      engine.addChannel("brown", { kind: "noise", color: "brown", volume: 1 }, { replaces: true });
      expect(lastChannelGain().gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.075);
    });

    it("fades a removed channel out before releasing its nodes", () => {
      engine.addChannel("brown", { kind: "noise", color: "brown", volume: 1 });
      const [generator] = context.workletNodes;
      const gain = lastChannelGain();

      engine.removeChannel("brown");

      expect(engine.hasChannel("brown")).toBe(false);
      expect(gain.gain.value).toBe(0);
      expect(generator.port.postMessage).not.toHaveBeenCalled();

      vi.advanceTimersByTime(FADE_DURATION_MS);
      expect(generator.port.postMessage).toHaveBeenCalledWith({ type: "stop" });
      expect(gain.connections.size).toBe(0);
    });

    it("throws for unknown channel ids", () => {
      expect(() => engine.setChannelVolume("missing", 1)).toThrow(/No channel/);
    });
  });

  describe("balance", () => {
    /** The left/right gains of the most recent balance stage. */
    const lastBalanceGains = () => {
      const splitter = context.splitters.at(-1);
      const sideGain = (output) =>
        splitter.routes.find((route) => route.output === output).destination;
      return { left: sideGain(0).gain, right: sideGain(1).gain };
    };

    it("routes the master output through a centred balance stage", async () => {
      await engine.init();

      expect(context.mergers[0].isConnectedTo(context.compressors[0])).toBe(true);
      expect(lastBalanceGains().left.value).toBe(1);
      expect(lastBalanceGains().right.value).toBe(1);
    });

    it("applies a master balance set before init, and ramps later changes", async () => {
      engine.setMasterBalance(-0.5);
      await engine.init();
      const gains = lastBalanceGains();
      expect(gains.left.value).toBe(1);
      expect(gains.right.value).toBe(0.5);

      engine.setMasterBalance(1);
      expect(gains.left.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, expect.any(Number));
      expect(gains.right.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, expect.any(Number));
    });

    it("rejects an invalid master balance immediately, even before init", () => {
      expect(() => engine.setMasterBalance(Number.NaN)).toThrow(RangeError);
    });

    it("gives each channel its own balance", async () => {
      await engine.init();
      engine.addChannel("tone", { kind: "tone", frequency: 1000, volume: 1, balance: 0.25 });
      const gains = lastBalanceGains();
      expect(gains.left.value).toBe(0.75);
      expect(gains.right.value).toBe(1);

      engine.setChannelBalance("tone", -1);
      expect(gains.right.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, expect.any(Number));
    });

    it("lets drift wander around the set balance, undisturbed by repeating a setting", async () => {
      engine = createAudioEngine({
        createContext: () => context,
        useMediaElement: false,
        random: () => 1,
      });
      await engine.init();
      engine.addChannel("tone", { kind: "tone", frequency: 1000, volume: 1, balance: 0.25 });
      const { left } = lastBalanceGains();
      engine.setDriftShape({ depth: 1, seconds: 8, sides: 0.25 });
      engine.setDrift(true);
      await engine.play();
      vi.advanceTimersByTime(8000);
      expect(left.setTargetAtTime).toHaveBeenLastCalledWith(0.5, 0, 4); // 25% + 25% right

      left.setTargetAtTime.mockClear();
      engine.setChannelBalance("tone", 0.25);
      expect(left.setTargetAtTime).not.toHaveBeenCalled();

      engine.setChannelSteady("tone", true);
      expect(left.setTargetAtTime).toHaveBeenLastCalledWith(0.75, 0, 1);
    });

    it("releases a removed channel's balance stage", async () => {
      await engine.init();
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      const merger = context.mergers.at(-1);

      engine.removeChannel("white");
      vi.advanceTimersByTime(FADE_DURATION_MS);

      expect(merger.connections.size).toBe(0);
    });
  });

  describe("limiter", () => {
    it("is the last stage before the output, with the browser's make-up gain undone", async () => {
      await engine.init();

      const [limiter] = context.compressors;
      expect(limiter.threshold.value).toBe(-3);
      expect(limiter.knee.value).toBe(0);
      expect(limiter.ratio.value).toBe(20);
      expect(limiter.attack.value).toBe(0.003);
      expect(limiter.release.value).toBe(0.25);
      expect(limiterTrim().gain.value).toBeCloseTo(10 ** ((-0.6 * 2.85) / 20));
      expect(limiterTrim().isConnectedTo(context.destination)).toBe(true);
    });
  });

  describe("tone channels", () => {
    beforeEach(() => engine.init());

    it("plays a sine at the given frequency and ramps pitch changes", () => {
      engine.addChannel("tone", { kind: "tone", frequency: 6000, volume: 1 });
      const [oscillator] = context.oscillators;

      expect(oscillator.type).toBe("sine");
      expect(oscillator.frequency.value).toBe(6000);
      expect(oscillator.start).toHaveBeenCalled();

      engine.setChannelFrequency("tone", 6250);
      expect(oscillator.frequency.setTargetAtTime).toHaveBeenCalledWith(
        6250,
        0,
        expect.any(Number),
      );
    });

    it("has no filter", () => {
      engine.addChannel("tone", { kind: "tone", frequency: 6000, volume: 1 });

      expect(() => engine.setChannelFilter("tone", { type: "notch" })).toThrow(
        /tones have no filter/,
      );
    });
  });

  describe("noise filters", () => {
    beforeEach(() => engine.init());

    const noiseNodes = () => {
      const filter = stageFilter();
      return {
        // The generator feeds the filter stage's input, which routes to the filter or past it.
        generator: [...context.workletNodes.at(-1).connections][0],
        filter,
        // The source's fixed output node is the gain the filter feeds.
        output: context.gains.find((node) => filter.isConnectedTo(node)),
      };
    };

    it("bypasses the filter by default", () => {
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      const { generator, filter, output } = noiseNodes();

      expect(generator.isConnectedTo(output)).toBe(true);
      expect(generator.isConnectedTo(filter)).toBe(false);
    });

    it("routes through a band-pass or notch filter at the given frequency", () => {
      engine.addChannel("white", {
        kind: "noise",
        color: "white",
        volume: 1,
        filter: { type: "bandpass", frequency: 4000 },
      });
      const { generator, filter } = noiseNodes();

      expect(generator.isConnectedTo(filter)).toBe(true);
      expect(filter.type).toBe("bandpass");
      expect(filter.frequency.value).toBe(4000);

      engine.setChannelFilter("white", { type: "notch" });
      vi.advanceTimersByTime(FILTER_SWITCH_MS);
      expect(filter.type).toBe("notch");
      expect(generator.isConnectedTo(filter)).toBe(true);
    });

    it("ramps the filter frequency when the pitch changes", () => {
      engine.addChannel("white", {
        kind: "noise",
        color: "white",
        volume: 1,
        filter: { type: "notch", frequency: 4000 },
      });
      const { filter } = noiseNodes();

      engine.setChannelFrequency("white", 4500);

      expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(4500, 0, expect.any(Number));
    });

    it("can switch the filter back off", () => {
      engine.addChannel("white", {
        kind: "noise",
        color: "white",
        volume: 1,
        filter: { type: "notch", frequency: 4000 },
      });
      const { generator, filter, output } = noiseNodes();

      engine.setChannelFilter("white", { type: "none" });
      vi.advanceTimersByTime(FILTER_SWITCH_MS);

      expect(generator.isConnectedTo(output)).toBe(true);
      expect(generator.isConnectedTo(filter)).toBe(false);
    });

    it("requires a frequency before a filter can be enabled", () => {
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });

      expect(() => engine.setChannelFilter("white", { type: "bandpass" })).toThrow(
        /frequency is required/,
      );
    });
  });

  describe("recording channels", () => {
    const onChannelError = vi.fn();
    const fetchArrayBuffer = vi.fn(async () => new ArrayBuffer(8));
    // Lets the fetch and decode promises settle (fake timers are on).
    const settle = () => vi.advanceTimersByTimeAsync(0);

    beforeEach(async () => {
      onChannelError.mockClear();
      fetchArrayBuffer.mockClear();
      engine = createAudioEngine({
        createContext: () => context,
        onChannelError,
        fetchArrayBuffer,
      });
      await engine.init();
    });

    it("loads the file and loops it into the channel", async () => {
      engine.addChannel("rain", { kind: "recording", url: "/sounds/rain.ogg", volume: 1 });
      await settle();

      expect(fetchArrayBuffer).toHaveBeenCalledWith("/sounds/rain.ogg");
      const [player] = context.bufferSources;
      expect(player.loop).toBe(true);
      expect(player.start).toHaveBeenCalled();
    });

    it("applies the recording's own level trim", async () => {
      const rain = { kind: "recording", url: "/sounds/rain.ogg", volume: 1 };
      engine.addChannel("rain", { ...rain, gainDb: -20 });
      engine.addChannel("plain", rain);
      await settle();

      const levels = context.bufferSources.map((player) => [...player.connections][0].gain.value);
      expect(levels).toEqual([expect.closeTo(0.1), 1]);
    });

    it("decodes a file only once when a channel is re-added", async () => {
      engine.addChannel("rain", { kind: "recording", url: "/sounds/rain.ogg", volume: 1 });
      await settle();
      engine.removeChannel("rain");
      engine.addChannel("rain", { kind: "recording", url: "/sounds/rain.ogg", volume: 1 });
      await settle();

      expect(context.decodeAudioData).toHaveBeenCalledTimes(1);
      expect(context.bufferSources).toHaveLength(2);
    });

    it("lets go of recordings that have been off for a while, but not ones still on", async () => {
      const add = async (id) => {
        engine.addChannel(id, { kind: "recording", url: `/sounds/${id}.ogg`, volume: 1 });
        await settle();
      };
      const remove = (id) => {
        engine.removeChannel(id);
        vi.advanceTimersByTime(FADE_DURATION_MS);
      };
      for (const id of ["rain", "wind", "fire", "fan"]) await add(id);
      for (const id of ["wind", "fire", "fan"]) remove(id);
      expect(fetchArrayBuffer).toHaveBeenCalledTimes(4);

      engine.addChannel("rain-2", { kind: "recording", url: "/sounds/rain.ogg", volume: 1 });
      await add("fan");
      await add("fire");
      expect(fetchArrayBuffer).toHaveBeenCalledTimes(4);

      await add("wind"); // released before the last two, so it has to load again
      expect(fetchArrayBuffer).toHaveBeenCalledTimes(5);
    });

    it("reports a file that fails to load", async () => {
      const error = new Error("HTTP 404");
      fetchArrayBuffer.mockRejectedValueOnce(error);

      engine.addChannel("rain", { kind: "recording", url: "/sounds/missing.ogg", volume: 1 });
      await settle();

      expect(onChannelError).toHaveBeenCalledWith("rain", error);
    });

    it("removes only the channels that failed to load, so they can be added again", async () => {
      fetchArrayBuffer.mockRejectedValueOnce(new Error("offline"));
      const rain = { kind: "recording", url: "/sounds/rain.ogg", volume: 1 };
      engine.addChannel("rain", rain);
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      await settle();
      expect(engine.hasChannel("rain")).toBe(true);

      expect(engine.removeFailedChannels()).toBe(true);
      expect(engine.hasChannel("rain")).toBe(false);
      expect(engine.hasChannel("white")).toBe(true);

      engine.addChannel("rain", rain);
      await settle();
      expect(context.bufferSources).toHaveLength(1);
      expect(engine.removeFailedChannels()).toBe(false);
    });

    it("can be band-passed or notched like noise", () => {
      engine.addChannel("rain", {
        kind: "recording",
        url: "/sounds/rain.ogg",
        volume: 1,
        filter: { type: "notch", frequency: 4000 },
      });
      const filter = stageFilter();
      expect(filter.type).toBe("notch");
      expect(filter.frequency.value).toBe(4000);

      engine.setChannelFilter("rain", { type: "bandpass" });
      engine.setChannelFrequency("rain", 6000);
      vi.advanceTimersByTime(FILTER_SWITCH_MS);

      expect(filter.type).toBe("bandpass");
      expect(filter.frequency.value).toBe(6000);
    });
  });

  describe("gentle drift", () => {
    it("moves each channel's drift gain within range, and back to unity when off", async () => {
      const values = [0, 1];
      engine = createAudioEngine({ createContext: () => context, random: () => values.shift() });
      await engine.init();
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      engine.addChannel("tone", { kind: "tone", frequency: 1000, volume: 1 });
      // Drift gains feed a channel gain; the master gain feeds the sleep fade instead.
      const driftGains = context.gains.filter(
        (gain) =>
          gain !== masterGain() &&
          [...gain.connections].some((node) => context.gains.includes(node) && feedsBalance(node)),
      );
      expect(driftGains).toHaveLength(2);

      await engine.play();
      engine.setDrift(true);
      vi.advanceTimersByTime(8000);

      expect(driftGains[0].gain.value).toBeCloseTo(10 ** (-4 / 20));
      expect(driftGains[1].gain.value).toBeCloseTo(10 ** (1 / 20));
      expect(engine.driftLevels()).toEqual({
        white: driftGains[0].gain.value,
        tone: driftGains[1].gain.value,
      });

      engine.setDrift(false);
      expect(driftGains.map((gain) => gain.gain.value)).toEqual([1, 1]);
    });

    it("runs only while playing", async () => {
      const random = vi.fn(() => 0.5);
      engine = createAudioEngine({ createContext: () => context, random });
      await engine.init();
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      engine.setDrift(true);
      vi.advanceTimersByTime(8000);
      expect(random).not.toHaveBeenCalled();

      await engine.play();
      vi.advanceTimersByTime(8000);
      expect(random).toHaveBeenCalledTimes(1);

      engine.pause();
      vi.advanceTimersByTime(80_000);
      expect(random).toHaveBeenCalledTimes(1);

      await engine.play();
      context.simulateStateChange("interrupted");
      vi.advanceTimersByTime(80_000);
      expect(random).toHaveBeenCalledTimes(1);
    });
  });

  describe("tone and pitch shift", () => {
    beforeEach(() => {
      engine = createAudioEngine({
        createContext: () => context,
        fetchArrayBuffer: async () => new ArrayBuffer(8),
      });
      return engine.init();
    });

    it("tilts a channel's tone with opposing shelves, flat by default", () => {
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
      expect(shelves().low.gain.value).toBe(0);
      expect(shelves().high.gain.value).toBe(0);

      engine.setChannelTone("white", -0.5);

      expect(shelves().low.gain.setTargetAtTime).toHaveBeenLastCalledWith(4, 0, expect.any(Number));
      expect(shelves().high.gain.setTargetAtTime).toHaveBeenLastCalledWith(
        -4,
        0,
        expect.any(Number),
      );
    });

    it("starts a recording at its shift and glides later shifts", async () => {
      engine.addChannel("rain", {
        kind: "recording",
        url: "/sounds/rain.ogg",
        volume: 1,
        shift: 12,
        tone: 1,
      });
      await vi.advanceTimersByTimeAsync(0); // let the fetch and decode settle
      const [player] = context.bufferSources;
      expect(player.playbackRate.value).toBe(2);
      expect(shelves().high.gain.value).toBe(8);

      engine.setChannelShift("rain", -12);

      expect(player.playbackRate.setTargetAtTime).toHaveBeenLastCalledWith(
        0.5,
        0,
        expect.any(Number),
      );
    });

    it("has no tone or shift where they make no sense", () => {
      engine.addChannel("tone", { kind: "tone", frequency: 1000, volume: 1 });
      engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });

      expect(() => engine.setChannelTone("tone", 0.5)).toThrow(/no tone control/);
      expect(() => engine.setChannelShift("white", 2)).toThrow(/only recordings/);
    });
  });

  it("dispose stops all channels and closes the context", async () => {
    await engine.init();
    engine.addChannel("white", { kind: "noise", color: "white", volume: 1 });
    const [generator] = context.workletNodes;

    await engine.dispose();

    expect(generator.port.postMessage).toHaveBeenCalledWith({ type: "stop" });
    expect(context.close).toHaveBeenCalled();
    expect(engine.isInitialized).toBe(false);
  });
});
