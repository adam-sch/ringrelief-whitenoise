import { balanceToGains, createBalance } from "./balance";
import {
  DRIFT_RANGE_DB,
  DRIFT_STEP_MS,
  DRIFT_TIME_CONSTANT,
  FADE_DURATION_MS,
  FADE_TIME_CONSTANT,
  NOISE_WORKLET_URL,
} from "./constants";
import { createMediaOutput } from "./media-output";
import { rampParam, volumeToGain } from "./params";
import { createNoiseSource } from "./sources/noise";
import { createBufferLoader, createRecordingSource } from "./sources/recording";
import { createTiltStage } from "./sources/tilt";
import { createToneSource } from "./sources/tone";

/**
 * @typedef {import("./sources/types").NoiseColor} NoiseColor
 * @typedef {import("./sources/types").FilterSettings} FilterSettings
 *
 * @typedef {{ kind: "noise", color: NoiseColor, volume: number, balance?: number, filter?: FilterSettings, tone?: number }} NoiseChannelSpec
 * @typedef {{ kind: "tone", frequency: number, volume: number, balance?: number }} ToneChannelSpec
 * @typedef {{ kind: "recording", url: string, volume: number, balance?: number, filter?: FilterSettings, tone?: number, shift?: number }} RecordingChannelSpec
 * @typedef {NoiseChannelSpec | ToneChannelSpec | RecordingChannelSpec} ChannelSpec
 *
 * @typedef {object} Channel
 * @property {ChannelSpec["kind"]} kind
 * @property {import("./sources/types").Source | import("./sources/types").NoiseSource} source
 * @property {GainNode} gain
 * @property {ReturnType<typeof createBalance>} balance
 * @property {ReturnType<typeof createTiltStage> | null} tilt the tone control; null for tone channels
 * @property {GainNode} drift slow level changes for gentle drift; unity when drift is off
 */

/** `latencyHint: "playback"` favours stable, power-efficient output over low latency. */
const defaultCreateContext = () => new AudioContext({ latencyHint: "playback" });

/**
 * Creates the audio engine: one AudioContext, a master gain, and any number of
 * independently controlled channels.
 *
 * Graph: channel source → tone (tilt, except pure tones) → drift → channel gain → channel balance → master gain → sleep fade →
 * master balance → destination.
 *
 * Framework-free on purpose — React reaches it only through the mixer hook.
 *
 * @param {object} [options]
 * @param {(id: string, error: unknown) => void} [options.onChannelError] called when a
 *   channel fails after it was added, e.g. its recording could not be loaded
 * @param {() => void} [options.onInterruption] called when the browser stops the audio
 *   while it is playing (a phone call, another app taking audio focus); the engine is
 *   then paused and `play()` resumes it
 * @param {boolean} [options.useMediaElement] play through an `<audio>` element so the
 *   OS shows media controls and keeps playing with the screen off (default true)
 * @param {() => HTMLAudioElement} [options.createMediaElement] injectable for tests
 * @param {() => AudioContext} [options.createContext] injectable for tests
 * @param {string} [options.workletUrl] injectable for tests
 * @param {(url: string) => Promise<ArrayBuffer>} [options.fetchArrayBuffer] injectable for tests
 * @param {() => number} [options.random] for gentle drift (injectable for tests)
 */
export function createAudioEngine({
  onChannelError,
  onInterruption,
  useMediaElement = true,
  createMediaElement,
  createContext = defaultCreateContext,
  workletUrl = NOISE_WORKLET_URL,
  fetchArrayBuffer,
  random = Math.random,
} = {}) {
  /** @type {AudioContext | null} */
  let context = null;
  /** @type {GainNode | null} */
  let master = null;
  /** Separate from the master gain so a sleep fade-out never touches the volume setting. */
  /** @type {GainNode | null} */
  let sleepFade = null;
  /** A scheduled sleep fade: when it starts (context time) and how long it takes. */
  /** @type {{ at: number, seconds: number } | null} */
  let sleepFadeSchedule = null;
  /** @type {ReturnType<typeof createBalance> | null} */
  let masterBalance = null;
  /** @type {ReturnType<typeof createBufferLoader> | null} */
  let loadBuffer = null;
  /** @type {ReturnType<typeof createMediaOutput>} */
  let mediaOutput = null;
  /** @type {Promise<void> | null} */
  let initPromise = null;
  let masterVolume = 1;
  let masterBalanceValue = 0;
  let playing = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let suspendTimer = null;
  /** @type {Map<string, Channel>} */
  const channels = new Map();
  /** @type {ReturnType<typeof setInterval> | null} */
  let driftTimer = null;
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
      ctx.addEventListener("statechange", () => {
        // pause() suspends only after setting playing = false, so a context that stops
        // running while we think we're playing was stopped by the browser.
        if (playing && ctx.state !== "running") {
          handleInterruption();
        }
      });
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const fade = ctx.createGain();
      const balance = createBalance(ctx, masterBalanceValue);
      gain.connect(fade).connect(balance.input);
      mediaOutput = useMediaElement
        ? createMediaOutput(ctx, {
            createElement: createMediaElement,
            onExternalPause: () => {
              if (playing) handleInterruption();
            },
          })
        : null;
      balance.output.connect(mediaOutput?.input ?? ctx.destination);
      context = ctx;
      loadBuffer = createBufferLoader(ctx, fetchArrayBuffer);
      master = gain;
      sleepFade = fade;
      masterBalance = balance;
    })();
    return initPromise;
  }

  /**
   * The browser or OS stopped the audio (a phone call, another app): mark the engine
   * paused so `play()` can start it again, and tell the caller.
   */
  function handleInterruption() {
    playing = false;
    sleepFadeSchedule = null;
    cancelPendingSuspend();
    master.gain.cancelScheduledValues(0);
    master.gain.value = 0; // nothing is audible now, so no click; play() fades in from here
    onInterruption?.();
  }

  /**
   * Stops using the media element and plays straight to the speakers instead.
   *
   * @param {AudioContext} ctx
   */
  function switchToDirectOutput(ctx) {
    masterBalance.output.disconnect();
    masterBalance.output.connect(ctx.destination);
    mediaOutput.dispose();
    mediaOutput = null;
  }

  /** Resumes output and fades the master volume in. */
  async function play() {
    const ctx = requireContext();
    cancelPendingSuspend();
    await ctx.resume();
    if (mediaOutput) {
      try {
        await mediaOutput.play();
      } catch (error) {
        // Still play, just without OS media controls.
        console.warn("Media element playback failed; using direct output", error);
        switchToDirectOutput(ctx);
      }
    }
    // The master gain is silent here, so restoring a finished sleep fade can't click.
    sleepFade.gain.cancelScheduledValues(0);
    sleepFade.gain.setValueAtTime(1, ctx.currentTime);
    applySleepFade(ctx);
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
    sleepFadeSchedule = null; // play() starts again at full level
    rampParam(ctx, master.gain, 0, FADE_TIME_CONSTANT);
    cancelPendingSuspend();
    suspendTimer = setTimeout(() => {
      suspendTimer = null;
      // Pausing the element any earlier would cut the fade off.
      mediaOutput?.pause();
      ctx.suspend();
    }, FADE_DURATION_MS);
  }

  /**
   * Schedules a slow fade of everything, for a sleep timer. It is scheduled on the
   * audio clock, not with a page timer, so it happens on time even when the browser
   * throttles timers (a phone with its screen off). It doesn't pause: call `pause()`
   * when the fade is done. `pause()` and `cancelSleepFade()` cancel it.
   *
   * @param {number} delaySeconds from now until the fade starts
   * @param {number} seconds until the output is inaudible (about −43 dB)
   */
  function scheduleSleepFade(delaySeconds, seconds) {
    const ctx = requireContext();
    sleepFadeSchedule = { at: ctx.currentTime + Math.max(0, delaySeconds), seconds };
    applySleepFade(ctx);
  }

  /** @param {BaseAudioContext} ctx */
  function applySleepFade(ctx) {
    if (!sleepFadeSchedule) return;
    const { at, seconds } = sleepFadeSchedule;
    sleepFade.gain.cancelScheduledValues(ctx.currentTime);
    sleepFade.gain.setTargetAtTime(0, Math.max(at, ctx.currentTime), seconds / 5);
  }

  /**
   * Gentle drift: every few seconds each sound glides to a slightly different level,
   * so a long session doesn't sound frozen. Levels only ever move a little, mostly
   * down, and slowly enough not to draw attention. Off returns every sound to its set
   * volume.
   *
   * @param {boolean} enabled
   */
  function setDrift(enabled) {
    if (enabled === (driftTimer !== null)) {
      return;
    }
    const ctx = requireContext();
    if (enabled) {
      driftTimer = setInterval(() => {
        for (const { drift } of channels.values()) {
          const db = DRIFT_RANGE_DB.min + random() * (DRIFT_RANGE_DB.max - DRIFT_RANGE_DB.min);
          rampParam(ctx, drift.gain, 10 ** (db / 20), DRIFT_TIME_CONSTANT);
        }
      }, DRIFT_STEP_MS);
    } else {
      clearInterval(driftTimer);
      driftTimer = null;
      for (const { drift } of channels.values()) {
        rampParam(ctx, drift.gain, 1, DRIFT_TIME_CONSTANT / 4);
      }
    }
  }

  /** Cancels a scheduled sleep fade, bringing the output back to full level if it had begun. */
  function cancelSleepFade() {
    const ctx = requireContext();
    sleepFadeSchedule = null;
    sleepFade.gain.cancelScheduledValues(ctx.currentTime);
    rampParam(ctx, sleepFade.gain, 1);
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
   * Can be called before init(); the value is applied when the context is created.
   *
   * @param {number} balance −1 (left) to 1 (right)
   */
  function setMasterBalance(balance) {
    balanceToGains(balance); // validates now, rather than failing later in init()
    masterBalance?.setBalance(balance);
    masterBalanceValue = balance;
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

    const source = createSource(ctx, id, spec);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const balance = createBalance(ctx, spec.balance);
    // A pure tone has no spectrum to tilt.
    const tilt = spec.kind === "tone" ? null : createTiltStage(ctx, spec.tone);
    const drift = ctx.createGain();
    if (tilt) {
      source.output.connect(tilt.input);
      tilt.output.connect(drift);
    } else {
      source.output.connect(drift);
    }
    drift.connect(gain).connect(balance.input);
    balance.output.connect(master);
    rampParam(ctx, gain.gain, volumeToGain(spec.volume), FADE_TIME_CONSTANT);

    channels.set(id, { kind: spec.kind, source, gain, balance, tilt, drift });
  }

  /**
   * @param {AudioContext} ctx
   * @param {string} id
   * @param {ChannelSpec} spec
   */
  function createSource(ctx, id, spec) {
    switch (spec.kind) {
      case "tone":
        return createToneSource(ctx, spec);
      case "noise":
        return createNoiseSource(ctx, spec);
      case "recording":
        return createRecordingSource(ctx, loadBuffer(spec.url), {
          filter: spec.filter,
          shift: spec.shift,
          onError: (error) => onChannelError?.(id, error),
        });
      default:
        throw new Error(`Unknown channel kind "${spec.kind}"`);
    }
  }

  /**
   * Fades a channel out, then releases its nodes. The id is free to reuse immediately.
   *
   * @param {string} id
   */
  function removeChannel(id) {
    const { source, gain, balance, tilt, drift } = requireChannel(id);
    channels.delete(id);
    rampParam(context, gain.gain, 0, FADE_TIME_CONSTANT);

    const timer = setTimeout(() => {
      removalTimers.delete(timer);
      source.stop();
      tilt?.disconnect();
      drift.disconnect();
      gain.disconnect();
      balance.disconnect();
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
   * @param {string} id a noise or recording channel
   * @param {number} tone −1 (darkest) to 1 (brightest)
   */
  function setChannelTone(id, tone) {
    const channel = requireChannel(id);
    if (!channel.tilt) {
      throw new Error(`Channel "${id}" is a tone channel; it has no tone control`);
    }
    channel.tilt.setTilt(tone);
  }

  /**
   * Shifts a recording's pitch (and with it, its speed).
   *
   * @param {string} id a recording channel
   * @param {number} semitones −12 to 12
   */
  function setChannelShift(id, semitones) {
    const channel = requireChannel(id);
    if (channel.kind !== "recording") {
      throw new Error(`Channel "${id}" is not a recording; only recordings can be shifted`);
    }
    channel.source.setShift(semitones);
  }

  /**
   * @param {string} id
   * @param {number} balance −1 (left) to 1 (right)
   */
  function setChannelBalance(id, balance) {
    requireChannel(id).balance.setBalance(balance);
  }

  /**
   * Sets a channel's pitch: the tone frequency, or the filter frequency of a noise or
   * recording channel.
   *
   * @param {string} id
   * @param {number} frequency Hz
   */
  function setChannelFrequency(id, frequency) {
    requireChannel(id).source.setFrequency(frequency);
  }

  /**
   * @param {string} id a noise or recording channel
   * @param {FilterSettings} filter
   */
  function setChannelFilter(id, filter) {
    const channel = requireChannel(id);
    if (channel.kind === "tone") {
      throw new Error(`Channel "${id}" is a tone channel; tones have no filter`);
    }
    channel.source.setFilter(filter);
  }

  /** Stops everything and closes the context. The engine can be initialized again afterwards. */
  async function dispose() {
    cancelPendingSuspend();
    clearInterval(driftTimer);
    driftTimer = null;
    removalTimers.forEach(clearTimeout);
    removalTimers.clear();
    channels.forEach(({ source }) => source.stop());
    channels.clear();

    mediaOutput?.dispose();
    mediaOutput = null;
    const ctx = context;
    context = null;
    loadBuffer = null;
    master = null;
    sleepFade = null;
    sleepFadeSchedule = null;
    masterBalance = null;
    initPromise = null;
    playing = false;
    await ctx?.close();
  }

  return {
    init,
    play,
    pause,
    setMasterVolume,
    setMasterBalance,
    scheduleSleepFade,
    cancelSleepFade,
    setDrift,
    addChannel,
    removeChannel,
    setChannelVolume,
    setChannelBalance,
    setChannelFrequency,
    setChannelFilter,
    setChannelTone,
    setChannelShift,
    dispose,
    /** @param {string} id */
    hasChannel: (id) => channels.has(id),
    get isInitialized() {
      return context !== null;
    },
    get isPlaying() {
      return playing;
    },
    /** Whether output goes through a media element, so the OS can show media controls. */
    get hasMediaOutput() {
      return mediaOutput !== null;
    },
  };
}
