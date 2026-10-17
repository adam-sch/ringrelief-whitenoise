import { FADE_DURATION_MS, FADE_TIME_CONSTANT, NOISE_WORKLET_URL } from "./constants";
import { rampParam, volumeToGain } from "./params";
import { createNoiseSource } from "./sources/noise";
import { createToneSource } from "./sources/tone";

/**
 * @typedef {import("./sources/types").NoiseColor} NoiseColor
 * @typedef {import("./sources/types").FilterSettings} FilterSettings
 *
 * @typedef {{ kind: "noise", color: NoiseColor, volume: number, filter?: FilterSettings }} NoiseChannelSpec
 * @typedef {{ kind: "tone", frequency: number, volume: number }} ToneChannelSpec
 * @typedef {NoiseChannelSpec | ToneChannelSpec} ChannelSpec
 *
 * @typedef {object} Channel
 * @property {ChannelSpec["kind"]} kind
 * @property {import("./sources/types").Source | import("./sources/types").NoiseSource} source
 * @property {GainNode} gain
 */

/** `latencyHint: "playback"` favours stable, power-efficient output over low latency. */
const defaultCreateContext = () => new AudioContext({ latencyHint: "playback" });

/**
 * Creates the audio engine: one AudioContext, a master gain, and any number of
 * independently controlled channels.
 *
 * Graph: channel source → channel gain → master gain → destination.
 *
 * Framework-free on purpose — React reaches it only through the mixer hook.
 *
 * @param {{ createContext?: () => AudioContext, workletUrl?: string }} [options]
 *   injectable for tests
 */
export function createAudioEngine({
  createContext = defaultCreateContext,
  workletUrl = NOISE_WORKLET_URL,
} = {}) {
  /** @type {AudioContext | null} */
  let context = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {Promise<void> | null} */
  let initPromise = null;
  let masterVolume = 1;
  let playing = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let suspendTimer = null;
  /** @type {Map<string, Channel>} */
  const channels = new Map();
  /** Pending cleanups for channels that are fading out. */
  const removalTimers = new Set();

  function requireContext() {
    if (!context) {
      throw new Error("Audio engine is not initialized; call init() from a user gesture first.");
    }
    return context;
  }

  /** @param {string} id */
  function requireChannel(id) {
    const channel = channels.get(id);
    if (!channel) {
      throw new Error(`No channel with id "${id}"`);
    }
    return channel;
  }

  function cancelPendingSuspend() {
    clearTimeout(suspendTimer);
    suspendTimer = null;
  }

  /**
   * Creates the AudioContext and loads the noise worklet. Safe to call repeatedly.
   *
   * Browsers only allow audio to start after a user gesture, so call this from a
   * click/tap handler. The context is created synchronously, before the first await,
   * so it is still inside the gesture.
   *
   * @returns {Promise<void>}
   */
  function init() {
    initPromise ??= (async () => {
      const ctx = createContext();
      try {
        await ctx.audioWorklet.addModule(workletUrl);
      } catch (error) {
        initPromise = null;
        await ctx.close();
        throw error;
      }
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      context = ctx;
      master = gain;
    })();
    return initPromise;
  }

  /** Resumes output and fades the master volume in. */
  async function play() {
    const ctx = requireContext();
    cancelPendingSuspend();
    await ctx.resume();
    rampParam(ctx, master.gain, volumeToGain(masterVolume), FADE_TIME_CONSTANT);
    playing = true;
  }

  /**
   * Fades the master volume out, then suspends the context. Suspending stops audio
   * processing entirely, which saves battery on mobile.
   */
  function pause() {
    const ctx = requireContext();
    if (!playing) {
      return;
    }
    playing = false;
    rampParam(ctx, master.gain, 0, FADE_TIME_CONSTANT);
    cancelPendingSuspend();
    suspendTimer = setTimeout(() => {
      suspendTimer = null;
      ctx.suspend();
    }, FADE_DURATION_MS);
  }

  /** @param {number} volume 0–1 */
  function setMasterVolume(volume) {
    const gain = volumeToGain(volume);
    masterVolume = volume;
    if (playing) {
      rampParam(requireContext(), master.gain, gain);
    }
  }

  /**
   * Adds a channel and fades it in.
   *
   * @param {string} id
   * @param {ChannelSpec} spec
   */
  function addChannel(id, spec) {
    const ctx = requireContext();
    if (channels.has(id)) {
      throw new Error(`A channel with id "${id}" already exists`);
    }

    const source =
      spec.kind === "tone" ? createToneSource(ctx, spec) : createNoiseSource(ctx, spec);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.output.connect(gain).connect(master);
    rampParam(ctx, gain.gain, volumeToGain(spec.volume), FADE_TIME_CONSTANT);

    channels.set(id, { kind: spec.kind, source, gain });
  }

  /**
   * Fades a channel out, then releases its nodes. The id is free to reuse immediately.
   *
   * @param {string} id
   */
  function removeChannel(id) {
    const { source, gain } = requireChannel(id);
    channels.delete(id);
    rampParam(context, gain.gain, 0, FADE_TIME_CONSTANT);

    const timer = setTimeout(() => {
      removalTimers.delete(timer);
      source.stop();
      gain.disconnect();
    }, FADE_DURATION_MS);
    removalTimers.add(timer);
  }

  /**
   * @param {string} id
   * @param {number} volume 0–1
   */
  function setChannelVolume(id, volume) {
    rampParam(context, requireChannel(id).gain.gain, volumeToGain(volume));
  }

  /**
   * Sets a channel's pitch: the tone frequency, or the noise filter's centre frequency.
   *
   * @param {string} id
   * @param {number} frequency Hz
   */
  function setChannelFrequency(id, frequency) {
    requireChannel(id).source.setFrequency(frequency);
  }

  /**
   * @param {string} id a noise channel
   * @param {FilterSettings} filter
   */
  function setChannelFilter(id, filter) {
    const channel = requireChannel(id);
    if (channel.kind !== "noise") {
      throw new Error(
        `Channel "${id}" is a ${channel.kind} channel; only noise channels have a filter`,
      );
    }
    channel.source.setFilter(filter);
  }

  /** Stops everything and closes the context. The engine can be initialized again afterwards. */
  async function dispose() {
    cancelPendingSuspend();
    removalTimers.forEach(clearTimeout);
    removalTimers.clear();
    channels.forEach(({ source }) => source.stop());
    channels.clear();

    const ctx = context;
    context = null;
    master = null;
    initPromise = null;
    playing = false;
    await ctx?.close();
  }

  return {
    init,
    play,
    pause,
    setMasterVolume,
    addChannel,
    removeChannel,
    setChannelVolume,
    setChannelFrequency,
    setChannelFilter,
    dispose,
    /** @param {string} id */
    hasChannel: (id) => channels.has(id),
    get isInitialized() {
      return context !== null;
    },
    get isPlaying() {
      return playing;
    },
  };
}
