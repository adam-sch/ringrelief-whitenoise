import { balanceToGains, createBalance } from "./balance";
import {
  FADE_DURATION_MS,
  FADE_TIME_CONSTANT,
  MASTER_RISE_TIME_CONSTANT,
  NOISE_WORKLET_URL,
  RAMP_TIME_CONSTANT,
  SOUND_RISE_TIME_CONSTANT,
} from "./constants";
import { createDrift } from "./drift";
import { createLimiter } from "./limiter";
import { createMediaOutput } from "./media-output";
import { rampParam, volumeToGain } from "./params";
import { createNoiseSource } from "./sources/noise";
import { createBufferCache, createRecordingSource } from "./sources/recording";
import { createTiltStage } from "./sources/tilt";
import { createToneSource } from "./sources/tone";

/**
 * @typedef {import("./sources/types").NoiseColor} NoiseColor
 * @typedef {import("./sources/types").FilterSettings} FilterSettings
 *
 * @typedef {{ kind: "noise", color: NoiseColor, volume: number, balance?: number, steady?: boolean, filter?: FilterSettings, tone?: number }} NoiseChannelSpec
 * @typedef {{ kind: "tone", frequency: number, volume: number, balance?: number, steady?: boolean }} ToneChannelSpec
 * @typedef {{ kind: "recording", url: string, volume: number, balance?: number, steady?: boolean, filter?: FilterSettings, tone?: number, shift?: number, gainDb?: number }} RecordingChannelSpec
 * @typedef {NoiseChannelSpec | ToneChannelSpec | RecordingChannelSpec} ChannelSpec
 *
 * @typedef {object} Channel
 * @property {ChannelSpec["kind"]} kind
 * @property {import("./sources/types").Source | import("./sources/types").NoiseSource} source
 * @property {GainNode} gain
 * @property {ReturnType<typeof createBalance>} balance
 * @property {ReturnType<typeof createTiltStage> | null} tilt the tone control; null for tone channels
 * @property {GainNode} drift slow level changes for gentle drift; unity when drift is off
 * @property {number} balanceValue the balance as set; gentle drift can add to it
 * @property {import("./drift").DriftTarget} driftTarget
 * @property {boolean} failed its recording could not be loaded, so it is silent
 */

/** `latencyHint: "playback"` favours stable, power-efficient output over low latency. */
const defaultCreateContext = () => new AudioContext({ latencyHint: "playback" });

/**
 * Creates the audio engine: one AudioContext, a master gain, and any number of
 * independently controlled channels.
 *
 * Graph: channel source → tone (tilt, except pure tones) → drift → channel gain → channel balance → master gain → sleep fade →
 * master balance → limiter → destination.
 *
 * Framework-free on purpose — React reaches it only through the mixer hook.
 *
 * @param {object} [options]
 * @param {(id: string, error: unknown) => void} [options.onChannelError] called when a
 *   channel fails after it was added, e.g. its recording could not be loaded
 * @param {() => void} [options.onInterruption] called when the browser stops the audio
 *   while it is playing (a phone call, another app taking audio focus); the engine is
 *   then paused and `play()` resumes it
 * @param {() => void} [options.onInterruptionEnd] called when the browser starts the audio
 *   again after such an interruption; call `play()` to go along with it. Not called if
 *   `pause()` was called in between.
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
  onInterruptionEnd,
  useMediaElement = true,
  createMediaElement,
  createContext = defaultCreateContext,
  workletUrl = NOISE_WORKLET_URL,
  fetchArrayBuffer,
  random,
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
  /** Last in the chain, so nothing after it can raise the level again. */
  /** @type {ReturnType<typeof createLimiter> | null} */
  let limiter = null;
  /** @type {ReturnType<typeof createBufferCache> | null} */
  let buffers = null;
  /** @type {ReturnType<typeof createMediaOutput>} */
  let mediaOutput = null;
  /** @type {Promise<void> | null} */
  let initPromise = null;
  let masterVolume = 1;
  /** The most the master volume is allowed to be, whatever it is set to. */
  let volumeCap = 1;
  /** The volume the master gain is at, or moving to, while playing. */
  let appliedVolume = 0;
  let masterBalanceValue = 0;
  /**
   * What the caller last asked for. `playing` follows it once the browser has really
   * started, which can take a while; until then a `pause()` only changes this.
   */
  let playWanted = false;
  let playing = false;
  /** Whether the last stop was an interruption that may resume by itself. */
  let interrupted = false;
  /** The start in progress, shared by every `play()` until it finishes. */
  /** @type {Promise<void> | null} */
  let starting = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let suspendTimer = null;
  /** @type {Map<string, Channel>} */
  const channels = new Map();
  const drift = createDrift({
    getContext: requireContext,
    getTargets: () => Array.from(channels.values(), (channel) => channel.driftTarget),
    random,
  });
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
        // Browsers leave it out on a page that came over plain http (other than localhost).
        if (!ctx.audioWorklet) throw new Error("this page has to be opened over https");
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
      const outputLimiter = createLimiter(ctx);
      gain.connect(fade).connect(balance.input);
      balance.output.connect(outputLimiter.input);
      mediaOutput = useMediaElement
        ? createMediaOutput(ctx, {
            createElement: createMediaElement,
            onExternalPause: () => {
              if (playWanted) handleInterruption();
            },
            onExternalPlay: handleExternalPlay,
          })
        : null;
      outputLimiter.output.connect(mediaOutput?.input ?? ctx.destination);
      context = ctx;
      buffers = createBufferCache(ctx, fetchArrayBuffer);
      master = gain;
      sleepFade = fade;
      masterBalance = balance;
      limiter = outputLimiter;
    })();
    return initPromise;
  }

  /**
   * The browser or OS stopped the audio (a phone call, another app): mark the engine
   * paused so `play()` can start it again, and tell the caller. The context is suspended
   * too; left running, it would go on rendering silence for as long as nobody plays.
   */
  function handleInterruption() {
    playWanted = false;
    interrupted = true;
    setPlaying(false);
    sleepFadeSchedule = null;
    if (context.state === "running") {
      rampParam(context, master.gain, 0, FADE_TIME_CONSTANT);
    } else {
      // The audio clock stands still, so a ramp would only play out after resuming.
      master.gain.cancelScheduledValues(0);
      master.gain.value = 0;
    }
    suspendAfterFade(context);
    onInterruption?.();
  }

  /** Something other than `play()` started the media element. */
  function handleExternalPlay() {
    if (playWanted) return; // play() is already on its way, e.g. from a lock-screen button
    if (interrupted) {
      onInterruptionEnd?.();
    } else {
      mediaOutput.pause(); // paused on purpose: stay paused
    }
  }

  /**
   * Stops using the media element and plays straight to the speakers instead.
   *
   * @param {AudioContext} ctx
   */
  function switchToDirectOutput(ctx) {
    limiter.output.disconnect();
    limiter.output.connect(ctx.destination);
    mediaOutput.dispose();
    mediaOutput = null;
  }

  /** @param {boolean} value */
  function setPlaying(value) {
    playing = value;
    appliedVolume = 0; // the output is silent, or on its way there, until play() raises it
    drift.setPlaying(value);
  }

  /**
   * Resumes output and fades the master volume in. Calling it again while it is starting
   * joins that start; `pause()` meanwhile calls it off.
   *
   * @returns {Promise<void>} settles once playback has started, or was called off
   */
  function play() {
    const ctx = requireContext();
    playWanted = true;
    interrupted = false;
    if (starting) {
      // The browser may be holding the first resume() back until a user gesture, and this
      // call can be that gesture.
      if (ctx.state !== "running") ctx.resume().catch(() => {}); // `starting` reports it
    } else if (!playing) {
      starting = start(ctx);
    }
    return starting ?? Promise.resolve();
  }

  /** @param {AudioContext} ctx */
  async function start(ctx) {
    /** Whether to stop here: paused, or disposed, while waiting for the browser. */
    const isCalledOff = () => {
      if (ctx !== context) return true;
      if (!playWanted) suspendAfterFade(ctx);
      return !playWanted;
    };
    try {
      cancelPendingSuspend();
      await ctx.resume();
      if (isCalledOff()) return;
      if (mediaOutput) {
        try {
          await mediaOutput.play();
        } catch (error) {
          if (isCalledOff()) return;
          // Still play, just without OS media controls.
          console.warn("Media element playback failed; using direct output", error);
          switchToDirectOutput(ctx);
        }
        if (isCalledOff()) return;
      }
      applySleepFade(ctx);
      setPlaying(true);
      applyMasterVolume(MASTER_RISE_TIME_CONSTANT);
    } catch (error) {
      if (ctx === context) playWanted = false; // so the caller can try again
      throw error;
    } finally {
      // Here rather than in a then(), so no play() can join a start that has finished.
      if (ctx === context) starting = null;
    }
  }

  /**
   * Fades the master volume out, then suspends the context. Suspending stops audio
   * processing entirely, which saves battery on mobile. After an interruption, this
   * keeps playback from resuming by itself.
   */
  function pause() {
    const ctx = requireContext();
    playWanted = false;
    interrupted = false;
    sleepFadeSchedule = null; // play() starts again at full level
    if (!playing) {
      return; // a start in progress sees that it was called off
    }
    setPlaying(false);
    rampParam(ctx, master.gain, 0, FADE_TIME_CONSTANT);
    suspendAfterFade(ctx);
  }

  /** @param {AudioContext} ctx */
  function suspendAfterFade(ctx) {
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

  /**
   * Glides back to full level from wherever an earlier sleep fade left it (after a quick
   * pause and play the output is still audible, so a jump would be too), then applies
   * the scheduled fade, if there is one.
   *
   * @param {BaseAudioContext} ctx
   */
  function applySleepFade(ctx) {
    sleepFade.gain.cancelScheduledValues(ctx.currentTime);
    rampParam(ctx, sleepFade.gain, 1, FADE_TIME_CONSTANT);
    if (sleepFadeSchedule) {
      const { at, seconds } = sleepFadeSchedule;
      sleepFade.gain.setTargetAtTime(
        0,
        Math.max(at, ctx.currentTime),
        Math.max(seconds / 5, FADE_TIME_CONSTANT),
      );
    }
  }

  /** Cancels a scheduled sleep fade, bringing the output back to full level if it had begun. */
  function cancelSleepFade() {
    sleepFadeSchedule = null;
    applySleepFade(requireContext());
  }

  /**
   * Moves the master gain to the master volume or the cap, whichever is lower. Does
   * nothing if it is already on its way there, so repeating a setting can't cut a slow
   * rise short.
   *
   * @param {number} timeConstant seconds
   */
  function applyMasterVolume(timeConstant) {
    const volume = Math.min(masterVolume, volumeCap);
    if (!playing || volume === appliedVolume) return;
    appliedVolume = volume;
    rampParam(context, master.gain, volumeToGain(volume), timeConstant);
  }

  /** @param {number} volume 0–1 */
  function setMasterVolume(volume) {
    volumeToGain(volume); // validates
    masterVolume = volume;
    applyMasterVolume(RAMP_TIME_CONSTANT);
  }

  /**
   * Limits the master volume without changing its setting. Can be called before init().
   *
   * @param {number} cap 0–1; 1 is no limit
   */
  function setVolumeCap(cap) {
    volumeToGain(cap); // validates
    const isRaised = cap > volumeCap;
    volumeCap = cap;
    applyMasterVolume(isRaised ? MASTER_RISE_TIME_CONSTANT : RAMP_TIME_CONSTANT);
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
   * @param {{ replaces?: boolean }} [options] `replaces`: it takes the place of a sound that is
   *   fading out, so it comes in as fast as that one goes
   */
  function addChannel(id, spec, { replaces = false } = {}) {
    const ctx = requireContext();
    if (channels.has(id)) {
      throw new Error(`A channel with id "${id}" already exists`);
    }

    const source = createSource(ctx, spec, (error) => {
      channel.failed = true;
      onChannelError?.(id, error);
    });
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const balance = createBalance(ctx, spec.balance);
    // A pure tone has no spectrum to tilt.
    const tilt = spec.kind === "tone" ? null : createTiltStage(ctx, spec.tone);
    const driftGain = ctx.createGain();
    if (tilt) {
      source.output.connect(tilt.input);
      tilt.output.connect(driftGain);
    } else {
      source.output.connect(driftGain);
    }
    driftGain.connect(gain).connect(balance.input);
    balance.output.connect(master);
    // Joining sounds that are playing already, it comes in slowly rather than startling.
    const timeConstant = playing && !replaces ? SOUND_RISE_TIME_CONSTANT : FADE_TIME_CONSTANT;
    rampParam(ctx, gain.gain, volumeToGain(spec.volume), timeConstant);

    /** @type {Channel} */
    const channel = {
      kind: spec.kind,
      source,
      gain,
      balance,
      tilt,
      drift: driftGain,
      volumeValue: spec.volume,
      balanceValue: spec.balance ?? 0,
      driftTarget: {
        level: driftGain.gain,
        steady: spec.steady ?? false,
        side: 0,
        setSide(side, timeConstant) {
          channel.driftTarget.side = side;
          applyBalance(channel, timeConstant);
        },
      },
      failed: false,
    };
    channels.set(id, channel);
  }

  /**
   * @param {AudioContext} ctx
   * @param {ChannelSpec} spec
   * @param {(error: unknown) => void} onError called later, never during this call
   */
  function createSource(ctx, spec, onError) {
    switch (spec.kind) {
      case "tone":
        return createToneSource(ctx, spec);
      case "noise":
        return createNoiseSource(ctx, spec);
      case "recording": {
        const { buffer, release } = buffers.acquire(spec.url);
        const source = createRecordingSource(ctx, buffer, {
          filter: spec.filter,
          shift: spec.shift,
          gainDb: spec.gainDb,
          onError,
        });
        return {
          ...source,
          stop() {
            source.stop();
            release();
          },
        };
      }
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
    const { source, gain, balance, tilt, drift: driftGain } = requireChannel(id);
    channels.delete(id);
    rampParam(context, gain.gain, 0, FADE_TIME_CONSTANT);

    const timer = setTimeout(() => {
      removalTimers.delete(timer);
      source.stop();
      tilt?.disconnect();
      driftGain.disconnect();
      gain.disconnect();
      balance.disconnect();
    }, FADE_DURATION_MS);
    removalTimers.add(timer);
  }

  /**
   * Removes the channels whose recording could not be loaded, so that adding them again
   * retries the load.
   *
   * @returns {boolean} whether there were any
   */
  function removeFailedChannels() {
    const failed = [...channels].filter(([, channel]) => channel.failed);
    failed.forEach(([id]) => removeChannel(id));
    return failed.length > 0;
  }

  /**
   * @param {string} id
   * @param {number} volume 0–1
   */
  function setChannelVolume(id, volume) {
    const channel = requireChannel(id);
    // Repeating a setting must not hurry a sound that is still coming in.
    if (volume === channel.volumeValue) return;
    channel.volumeValue = volume;
    rampParam(context, channel.gain.gain, volumeToGain(volume));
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
    balanceToGains(balance); // validates
    const channel = requireChannel(id);
    // Repeating a setting must not hurry a slow side-to-side drift along.
    if (balance === channel.balanceValue) return;
    channel.balanceValue = balance;
    applyBalance(channel);
  }

  /**
   * @param {Channel} channel
   * @param {number} [timeConstant] seconds
   */
  function applyBalance({ balance, balanceValue, driftTarget }, timeConstant) {
    balance.setBalance(balanceValue + driftTarget.side, timeConstant); // which clamps it
  }

  /**
   * @param {string} id
   * @param {boolean} steady whether to leave the channel out of gentle drift
   */
  function setChannelSteady(id, steady) {
    const { driftTarget } = requireChannel(id);
    if (steady === driftTarget.steady) return;
    driftTarget.steady = steady;
    if (steady) drift.settle(driftTarget);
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
    drift.reset();
    removalTimers.forEach(clearTimeout);
    removalTimers.clear();
    channels.forEach(({ source }) => source.stop());
    channels.clear();

    mediaOutput?.dispose();
    mediaOutput = null;
    const ctx = context;
    context = null;
    buffers = null;
    master = null;
    sleepFade = null;
    sleepFadeSchedule = null;
    masterBalance = null;
    limiter = null;
    initPromise = null;
    starting = null;
    playWanted = false;
    interrupted = false;
    playing = false;
    await ctx?.close();
  }

  return {
    init,
    play,
    pause,
    setMasterVolume,
    setVolumeCap,
    setMasterBalance,
    scheduleSleepFade,
    cancelSleepFade,
    /** Gentle drift on or off (see `drift.js`). */
    setDrift: drift.setEnabled,
    /** How far and how often it moves. */
    setDriftShape: drift.setShape,
    setChannelSteady,
    /**
     * Where gentle drift has each sound right now, for showing it.
     *
     * @returns {Record<string, number>} gain per channel id; 1 is the level as set
     */
    driftLevels: () =>
      Object.fromEntries(Array.from(channels, ([id, { drift }]) => [id, drift.gain.value])),
    addChannel,
    removeChannel,
    removeFailedChannels,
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
    /** Whether it is playing or about to: true from `play()` until something stops it. */
    get isPlayWanted() {
      return playWanted;
    },
    /** Whether output goes through a media element, so the OS can show media controls. */
    get hasMediaOutput() {
      return mediaOutput !== null;
    },
  };
}
