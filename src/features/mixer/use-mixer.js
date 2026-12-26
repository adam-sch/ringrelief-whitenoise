import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { createAudioEngine } from "@/lib/audio/engine";
import { createBackup, mergeMixes, parseBackup } from "./backup";
import { mixerReducer } from "./mixer-state";
import { syncMediaSession } from "./media-session";
import { countMissingSounds, loadMixerState, parseMix, toMix } from "./mixer-storage";
import { missingSoundsText } from "./RecentChange";
import { loadSavedMixes, withMix, withMixAt, withoutMix } from "./saved-mixes";
import { decodeMixFragment, isMixFragment } from "./share-link";
import { loadStars } from "./sound-browser";
import { syncEngine } from "./sync-engine";
import { usePersistedMix } from "./use-persisted-mix";
import { useSavedData } from "./use-saved-data";
import { endOf, held, HELD_FOR_MS, loadSleepTimer, running, storeSleepTimer } from "./sleep-timer";
import { loadVolumeCap, storeVolumeCap } from "./volume-cap";

/** The sleep timer fades out over its last minute. */
export const SLEEP_FADE_SECONDS = 60;

/**
 * What Play starts with when no sound is on. The app makes it itself, so it needs no download.
 * With the default master volume its gain is 24 dB below full (0.8³ × 0.5³, see volumeToGain).
 */
export const STARTER = Object.freeze({ id: "pink-noise", volume: 0.8 });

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
 * @param {{ id: string, reason: string }[]} failed
 * @returns {string | null} e.g. "Ocean waves could not be loaded: no connection"
 */
function describeFailed(failed) {
  if (failed.length === 0) return null;
  const { id, reason } = failed.at(-1);
  const what =
    failed.length === 1 ? SOUNDS.find((sound) => sound.id === id).label : `${failed.length} sounds`;
  return `${what} could not be loaded: ${reason}`;
}

/**
 * @returns {{ mix: unknown } | null} null when the address holds no mix link; `mix` is
 *   null when it does but the mix can't be read
 */
function readSharedLink() {
  const { hash } = window.location;
  return isMixFragment(hash) ? { mix: decodeMixFragment(hash) } : null;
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
  /** The last load, delete or restore, until something else changes. */
  const [recent, setRecent] = useState(
    /** @type {import("./RecentChange").Recent | null} */ (null),
  );

  /**
   * Undoing a restore puts whole lists back, which would also undo anything done to them
   * since. So a new star, or a change in another tab, ends that offer.
   */
  function forgetRestore() {
    setRecent((current) => (current?.kind === "restored" ? null : current));
  }

  const { storage, savedMixes, changeSavedMixes, stars, changeStars, reportSaved, savingFailed } =
    useSavedData(forgetRestore);
  const [state, dispatchAction] = useReducer(mixerReducer, undefined, () =>
    loadMixerState(storage),
  );
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  /** Recordings that could not be loaded, with the reason; they can be loaded again. */
  const [failed, setFailed] = useState(/** @type {{ id: string, reason: string }[]} */ ([]));
  // One that has been turned off since is no problem any more, and starts afresh when it is
  // turned on again. Forgotten while rendering, so the message is never shown in between.
  const missing = failed.filter(({ id }) => state.sounds[id]?.enabled);
  if (missing.length < failed.length) setFailed(missing);
  const error = problem ?? describeFailed(missing);
  /** @type {import("react").RefObject<ReturnType<typeof createAudioEngine> | null>} */
  const engineRef = useRef(null);
  const [sleepTimer, setSleepTimer] = useState(() => loadSleepTimer(storage));
  /** When it stops playback (a Date.now() timestamp), or null if it is off or held. */
  const sleepEndsAt = endOf(sleepTimer);
  /** The mix in this page's link (`#mix=…`), offered until loaded or dismissed. */
  const [sharedLink, setSharedLink] = useState(readSharedLink);
  /** Name of the saved mix last loaded, shown on the lock screen. */
  const [mixName, setMixName] = useState(/** @type {string | null} */ (null));
  /** The most the master volume can be set to on this device, or null for no limit. */
  const [volumeCap, setVolumeCap] = useState(() => loadVolumeCap(storage));
  /** Counts loaded mixes, so that steps back to values of another mix can be forgotten. */
  const [mixCount, setMixCount] = useState(0);

  /** @param {import("./mixer-state").MixerAction} action */
  function dispatch(action) {
    // Any change to the mix makes an open offer to undo stale.
    if (action.type !== "play" && action.type !== "pause") setRecent(null);
    if (action.type === "loadMix") setMixCount((count) => count + 1);
    dispatchAction(action);
  }

  usePersistedMix(state, storage, (saved) => reportSaved("mixer", saved));

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine?.isInitialized) {
      return;
    }
    engine.setVolumeCap(volumeCap ?? 1); // before syncing, which may start playback
    applyState(engine, state, setProblem);
  }, [state, volumeCap]);

  function clearError() {
    setProblem(null);
    setFailed([]);
  }

  function reloadFailedSounds() {
    const engine = engineRef.current;
    if (!engine?.isInitialized || !engine.removeFailedChannels()) {
      return;
    }
    clearError(); // it comes back if they fail again
    applyState(engine, state, setProblem);
  }

  // Back online: try the recordings that could not be loaded again.
  const onOnline = useEffectEvent(() => reloadFailedSounds());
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
  // doesn't offer it again. Opening a link in a tab that already has the app only changes
  // the fragment: the page doesn't load again, but `hashchange` fires.
  useEffect(() => {
    function clearSharedLink() {
      if (isMixFragment(window.location.hash)) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    }
    function handleHashChange() {
      const link = readSharedLink();
      if (!link) return;
      setSharedLink(link);
      clearSharedLink();
    }
    clearSharedLink();
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    storeSleepTimer(sleepTimer, storage);
    if (sleepTimer === null || !("heldAt" in sleepTimer)) return;
    const forget = setTimeout(
      () => setSleepTimer(null),
      Math.max(0, sleepTimer.heldAt + HELD_FOR_MS - Date.now()),
    );
    return () => clearTimeout(forget);
  }, [sleepTimer, storage]);

  // Sleep timer: fade out over the last SLEEP_FADE_SECONDS, then pause. The fade is
  // scheduled on the audio clock up front, because phones throttle page timers with the
  // screen off; the pause only needs to happen eventually. Re-runs when playback starts
  // again after an interruption, during which the timer goes on.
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
    applyMix(saved.mix, "saved", saved.name);
  }

  /**
   * Replaces the current sounds with a mix, offering the old ones back if any was on.
   *
   * @param {unknown} mix as stored or shared
   * @param {import("./RecentChange").Recent["source"]} source
   * @param {string | null} name
   */
  function applyMix(mix, source, name) {
    const undo = activeLabels.length > 0 ? { mix: toMix(state), mixName } : null;
    const missing = countMissingSounds(mix);
    dispatch({ type: "loadMix", mix: parseMix(mix) });
    setMixName(name);
    if (undo || missing > 0) setRecent({ kind: "loaded", source, name, missing, undo });
  }

  /** @param {string} name */
  function deleteMix(name) {
    changeSavedMixes((mixes) => {
      const index = mixes.findIndex((entry) => entry.name === name);
      if (index !== -1) {
        const undo = { entry: mixes[index], index, mixName };
        setRecent({ kind: "deleted", source: "saved", name, missing: 0, undo });
      }
      return withoutMix(mixes, name);
    });
    if (name === mixName) setMixName(null);
  }

  /** Reads storage rather than this tab's copy, so the file has every tab's changes. */
  function backUp() {
    return createBackup({
      mixer: toMix(state),
      mixes: loadSavedMixes(storage),
      stars: loadStars(storage),
    });
  }

  /**
   * @param {string} text a backup file
   * @throws {Error} if the file is no good; nothing has changed then
   */
  function restore(text) {
    const backup = parseBackup(text);
    const mixesBefore = loadSavedMixes(storage);
    const starsBefore = loadStars(storage);
    /** @type {import("./RecentChange").RecentUndo} */
    const undo = { mixes: mixesBefore, stars: starsBefore, mix: toMix(state), mixName };
    const { added, replaced } = mergeMixes(mixesBefore, backup.mixes);
    changeSavedMixes((mixes) => mergeMixes(mixes, backup.mixes).mixes);
    changeStars((current) => ({ ...current, ...backup.stars }));

    const parts = [`Restored. Mixes: ${added} added, ${replaced} replaced.`];
    if (backup.skipped > 0) parts.push(`${backup.skipped} damaged and left out.`);
    // The sounds playing now are only replaced when there are none.
    if (activeLabels.length === 0) {
      dispatch({ type: "loadMix", mix: parseMix(backup.mixer) });
      setMixName(null);
      const missing = countMissingSounds(backup.mixer);
      if (missing > 0) parts.push(`Current mix: ${missingSoundsText(missing)}`);
    }
    const summary = parts.join(" ");
    setRecent({ kind: "restored", source: "backup", name: null, missing: 0, summary, undo });
  }

  function undoRecent() {
    if (!recent?.undo) return;
    const { mix, entry, index, mixes, stars: oldStars, mixName: previousName } = recent.undo;
    if (entry) changeSavedMixes((mixes) => withMixAt(mixes, index, entry));
    if (mixes) changeSavedMixes(() => mixes);
    if (oldStars) changeStars(() => oldStars);
    if (mix) dispatch({ type: "loadMix", mix });
    setMixName(previousName);
    setRecent(null);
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
    setSleepTimer((timer) => held(timer, Date.now())); // off if its time is up
    dispatch({ type: "pause" });
  }

  /** @param {number} minutes */
  function startSleepTimer(minutes) {
    if (engineRef.current?.isInitialized) engineRef.current.cancelSleepFade();
    const now = Date.now();
    const timer = { left: minutes * 60_000, heldAt: now };
    setSleepTimer(state.playing ? running(timer, now) : timer);
  }

  function cancelSleepTimer() {
    if (engineRef.current?.isInitialized) engineRef.current.cancelSleepFade();
    setSleepTimer(null);
  }

  /** @param {number | null} cap */
  function changeVolumeCap(cap) {
    reportSaved("volumeCap", storeVolumeCap(cap, storage));
    setVolumeCap(cap);
  }

  /** @param {number} volume */
  function setMasterVolume(volume) {
    dispatch({ type: "setMasterVolume", volume: Math.min(volume, volumeCap ?? 1) });
  }

  async function play() {
    if (isSleepTimerOver()) setSleepTimer(null); // or it would pause again at once
    try {
      engineRef.current ??= createAudioEngine({
        // The browser stopped the audio (a call, another app): show it as paused, so the
        // button offers Play rather than a Pause that does nothing. The sleep timer
        // keeps its end time.
        onInterruption: () => dispatch({ type: "pause" }),
        onInterruptionEnd: () => interruptionEndRef.current(),
        onChannelError: (id, cause) => {
          setFailed((others) => [
            ...others.filter((other) => other.id !== id),
            { id, reason: cause.message },
          ]);
        },
      });
      await engineRef.current.init();
      clearError();
      setSleepTimer((timer) => running(timer, Date.now()));
      dispatch({ type: "play" });
    } catch (cause) {
      setProblem(`Audio could not start: ${cause.message}`);
    }
  }

  function togglePlayback() {
    if (state.playing) return pause();
    // Somebody who has just opened the app at night gets sound with one tap.
    if (activeLabels.length === 0) dispatch({ type: "startWith", ...STARTER });
    return play();
  }

  return {
    state,
    mixCount,
    /** Where gentle drift has each sound now, as a gain per sound id; empty before Play. */
    readDrift: () => (engineRef.current?.isInitialized ? engineRef.current.driftLevels() : {}),
    error,
    dismissError: clearError,
    /** Loads the recordings that failed again; undefined when the error is about something
     * else, which pressing Play tries again. */
    reloadFailedSounds:
      problem === null && missing.length > 0
        ? () => {
            clearError(); // also when the failed sound has been turned off since
            reloadFailedSounds();
          }
        : undefined,
    stars,
    changeStars: (change) => {
      changeStars(change);
      forgetRestore();
    },
    savingFailed,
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
    /** Replaces the filters of the other sounds, so it can be taken back. */
    notchOthersAt: (frequency) => {
      const undo = { mix: toMix(state), mixName };
      dispatch({ type: "notchOthersAt", frequency });
      const summary = `The other sounds have a notch at ${Math.round(frequency)} Hz.`;
      setRecent({ kind: "notched", source: "saved", name: null, missing: 0, summary, undo });
    },
    sleepTimer,
    sleepEndsAt,
    startSleepTimer,
    cancelSleepTimer,
    savedMixes,
    saveMix: (name) => {
      changeSavedMixes((mixes) => withMix(mixes, name, toMix(state)));
      setRecent(null);
    },
    deleteMix,
    recent,
    undoRecent,
    backUp,
    restore,
    loadMix,
    mixName,
    sharedLink,
    acceptSharedMix: () => {
      if (!sharedLink?.mix) return;
      applyMix(sharedLink.mix, "link", null);
      setSharedLink(null);
    },
    dismissSharedMix: () => setSharedLink(null),
    setDrift: (drift) => dispatch({ type: "setDrift", drift }),
    setDriftShape: (shape) => dispatch({ type: "setDriftShape", shape }),
    setSoundSteady: (id, steady) => dispatch({ type: "setSoundSteady", id, steady }),
  };
}
