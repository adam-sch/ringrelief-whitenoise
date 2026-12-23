import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { createAudioEngine } from "@/lib/audio/engine";
import { mixerReducer } from "./mixer-state";
import { syncMediaSession } from "./media-session";
import { loadMixerState, saveMixerState, toMix } from "./mixer-storage";
import { loadSavedMixes, storeSavedMixes, withMix, withoutMix } from "./saved-mixes";
import { decodeMixFragment } from "./share-link";
import { syncEngine } from "./sync-engine";
import { loadVolumeCap, storeVolumeCap } from "./volume-cap";

/** The sleep timer fades out over its last minute. */
export const SLEEP_FADE_SECONDS = 60;

/**
 * Runs `syncEngine` and reports both ways it can fail: by throwing, or by returning a
 * `play()` that fails later.
 *
 * @param {ReturnType<typeof createAudioEngine>} engine
 * @param {import("./mixer-state").MixerState} state
 * @param {(message: string) => void} onError
 */
async function applyState(engine, state, onError) {
  try {
    await syncEngine(engine, state);
  } catch (cause) {
    onError(`Audio playback failed: ${cause.message}`);
  }
}

/**
 * Mixer state plus the bridge to the audio engine.
 *
 * State lives in a reducer; an effect keeps the engine in sync with it (the engine
 * is an external system, which is what effects are for). The engine is created on
 * the first Play, inside the click handler, because browsers only allow audio to
 * start from a user gesture.
 *
 * Reads localStorage while initializing, so it must only run in the browser
 * (see ClientMixer).
 */
export function useMixer() {
  const [state, dispatch] = useReducer(mixerReducer, undefined, () => loadMixerState());
  const [error, setError] = useState(/** @type {string | null} */ (null));
  /** @type {import("react").RefObject<ReturnType<typeof createAudioEngine> | null>} */
  const engineRef = useRef(null);
  /** When the sleep timer stops playback (a Date.now() timestamp), or null if it's off. */
  const [sleepEndsAt, setSleepEndsAt] = useState(/** @type {number | null} */ (null));
  const [savedMixes, setSavedMixes] = useState(() => loadSavedMixes());
  /** A mix shared in this page's link (`#mix=…`), offered until loaded or dismissed. */
  const [sharedMix, setSharedMix] = useState(() => decodeMixFragment(window.location.hash));
  /** Name of the saved mix last loaded, shown on the lock screen. */
  const [mixName, setMixName] = useState(/** @type {string | null} */ (null));
  /** The most the master volume can be set to on this device, or null for no limit. */
  const [volumeCap, setVolumeCap] = useState(() => loadVolumeCap());

  useEffect(() => {
    saveMixerState(state);
  }, [state]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine?.isInitialized) {
      return;
    }
    engine.setVolumeCap(volumeCap ?? 1); // before syncing, which may start playback
    applyState(engine, state, setError);
  }, [state, volumeCap]);

  // Back online: try the recordings that could not be loaded again.
  const onOnline = useEffectEvent(() => {
    const engine = engineRef.current;
    if (!engine?.isInitialized || !engine.removeFailedChannels()) {
      return;
    }
    setError(null); // it comes back if they fail again
    applyState(engine, state, setError);
  });
  useEffect(() => {
    const handleOnline = () => onOnline();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  // Take the shared mix out of the address bar once read, so a reload or a bookmark
  // doesn't offer it again.
  useEffect(() => {
    if (decodeMixFragment(window.location.hash)) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  // Sleep timer: fade out over the last SLEEP_FADE_SECONDS, then pause. The fade is
  // scheduled on the audio clock up front, because phones throttle page timers with the
  // screen off; the pause only needs to happen eventually. Re-runs when playback starts,
  // so a timer set while paused still gets its fade.
  const onSleepTimerEnd = useEffectEvent(() => pause());
  useEffect(() => {
    if (sleepEndsAt === null) {
      return;
    }
    const remaining = Math.max(0, sleepEndsAt - Date.now()) / 1000;
    const engine = engineRef.current;
    if (state.playing && engine?.isInitialized) {
      const fade = Math.min(SLEEP_FADE_SECONDS, remaining);
      engine.scheduleSleepFade(remaining - fade, fade);
    }
    const endTimer = setTimeout(() => onSleepTimerEnd(), remaining * 1000);
    return () => clearTimeout(endTimer);
  }, [sleepEndsAt, state.playing]);

  // The browser started the audio again after an interruption (a call ended): carry on,
  // unless the sleep timer ran out meanwhile. The engine keeps one callback for its whole
  // life, so it goes through a ref to an Effect Event, which sees the latest state.
  const interruptionEndRef = useRef(() => {});
  const onInterruptionEnd = useEffectEvent(() => (isSleepTimerOver() ? pause() : play()));
  useEffect(() => {
    interruptionEndRef.current = () => onInterruptionEnd();
  }, []);

  // Lock-screen / notification controls. The handlers are Effect Events: they always see
  // the latest play(), but changing it doesn't re-run the effect. The effect re-runs only
  // when what the OS should display changes.
  const onMediaPlay = useEffectEvent(() => play());
  const onMediaPause = useEffectEvent(() => pause());
  const onMediaStep = useEffectEvent((/** @type {1 | -1} */ step) => stepMix(step));
  const hasMixes = savedMixes.length > 0;
  const activeLabels = SOUNDS.filter((sound) => state.sounds[sound.id].enabled).map(
    (sound) => sound.label,
  );
  const labelsKey = activeLabels.join("\n");
  useEffect(() => {
    return syncMediaSession({
      playing: state.playing,
      labels: labelsKey ? labelsKey.split("\n") : [],
      onPlay: () => onMediaPlay(),
      onPause: () => onMediaPause(),
      mixName: mixName ?? undefined,
      // ⏮ / ⏭ on the lock screen or a headset step through saved mixes.
      onNext: hasMixes ? () => onMediaStep(1) : undefined,
      onPrevious: hasMixes ? () => onMediaStep(-1) : undefined,
    });
  }, [state.playing, labelsKey, mixName, hasMixes]);

  /** @param {string} name */
  function loadMix(name) {
    const saved = savedMixes.find((entry) => entry.name === name);
    if (!saved) return;
    dispatch({ type: "loadMix", mix: saved.mix });
    setMixName(saved.name);
  }

  /** @param {1 | -1} step */
  function stepMix(step) {
    if (savedMixes.length === 0) return;
    const current = savedMixes.findIndex((entry) => entry.name === mixName);
    const next =
      current === -1
        ? step > 0
          ? 0
          : savedMixes.length - 1
        : (current + step + savedMixes.length) % savedMixes.length;
    loadMix(savedMixes[next].name);
  }

  /** Page timers can run late in the background, so check the clock, not the timer. */
  function isSleepTimerOver() {
    return sleepEndsAt !== null && Date.now() >= sleepEndsAt;
  }

  function pause() {
    // Told directly, because after an interruption `state.playing` is already false: this
    // is what keeps the engine from resuming by itself.
    if (engineRef.current?.isInitialized) engineRef.current.pause();
    setSleepEndsAt(null);
    dispatch({ type: "pause" });
  }

  /** @param {number} minutes */
  function startSleepTimer(minutes) {
    if (engineRef.current?.isInitialized) engineRef.current.cancelSleepFade();
    setSleepEndsAt(Date.now() + minutes * 60_000);
  }

  function cancelSleepTimer() {
    if (engineRef.current?.isInitialized) engineRef.current.cancelSleepFade();
    setSleepEndsAt(null);
  }

  /** @param {(mixes: import("./saved-mixes").SavedMix[]) => import("./saved-mixes").SavedMix[]} update */
  function updateSavedMixes(update) {
    const next = update(savedMixes);
    storeSavedMixes(next);
    setSavedMixes(next);
  }

  /** @param {number | null} cap */
  function changeVolumeCap(cap) {
    storeVolumeCap(cap);
    setVolumeCap(cap);
  }

  /** @param {number} volume */
  function setMasterVolume(volume) {
    dispatch({ type: "setMasterVolume", volume: Math.min(volume, volumeCap ?? 1) });
  }

  async function play() {
    if (isSleepTimerOver()) setSleepEndsAt(null); // or it would pause again at once
    try {
      engineRef.current ??= createAudioEngine({
        // The browser stopped the audio (a call, another app): show it as paused, so the
        // button offers Play rather than a Pause that does nothing. The sleep timer
        // keeps its end time.
        onInterruption: () => dispatch({ type: "pause" }),
        onInterruptionEnd: () => interruptionEndRef.current(),
        onChannelError: (id, cause) => {
          const label = SOUNDS.find((sound) => sound.id === id)?.label ?? id;
          setError(`${label} could not be loaded: ${cause.message}`);
        },
      });
      await engineRef.current.init();
      setError(null);
      dispatch({ type: "play" });
    } catch (cause) {
      setError(`Audio could not start: ${cause.message}`);
    }
  }

  function togglePlayback() {
    return state.playing ? pause() : play();
  }

  return {
    state,
    error,
    togglePlayback,
    setMasterVolume,
    volumeCap,
    setVolumeCap: () => changeVolumeCap(state.masterVolume),
    removeVolumeCap: () => {
      setMasterVolume(state.masterVolume); // so that removing the cap can't make it louder
      changeVolumeCap(null);
    },
    setMasterBalance: (balance) => dispatch({ type: "setMasterBalance", balance }),
    toggleSound: (id) => dispatch({ type: "toggleSound", id }),
    setSoundVolume: (id, volume) => dispatch({ type: "setSoundVolume", id, volume }),
    setSoundBalance: (id, balance) => dispatch({ type: "setSoundBalance", id, balance }),
    setSoundFrequency: (id, frequency) => dispatch({ type: "setSoundFrequency", id, frequency }),
    setSoundFilter: (id, filter) => dispatch({ type: "setSoundFilter", id, filter }),
    setSoundWidth: (id, width) => dispatch({ type: "setSoundWidth", id, width }),
    setSoundTone: (id, tone) => dispatch({ type: "setSoundTone", id, tone }),
    setSoundShift: (id, shift) => dispatch({ type: "setSoundShift", id, shift }),
    notchOthersAt: (frequency) => dispatch({ type: "notchOthersAt", frequency }),
    sleepEndsAt,
    startSleepTimer,
    cancelSleepTimer,
    savedMixes,
    saveMix: (name) => updateSavedMixes((mixes) => withMix(mixes, name, toMix(state))),
    deleteMix: (name) => {
      updateSavedMixes((mixes) => withoutMix(mixes, name));
      if (name === mixName) setMixName(null);
    },
    loadMix,
    mixName,
    sharedMix,
    acceptSharedMix: () => {
      if (!sharedMix) return;
      dispatch({ type: "loadMix", mix: sharedMix });
      setMixName(null);
      setSharedMix(null);
    },
    dismissSharedMix: () => setSharedMix(null),
    setDrift: (drift) => dispatch({ type: "setDrift", drift }),
  };
}
