import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { createAudioEngine } from "@/lib/audio/engine";
import { mixerReducer } from "./mixer-state";
import { syncMediaSession } from "./media-session";
import { loadMixerState, saveMixerState } from "./mixer-storage";
import { syncEngine } from "./sync-engine";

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

  useEffect(() => {
    saveMixerState(state);
  }, [state]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine?.isInitialized) {
      return;
    }
    Promise.resolve(syncEngine(engine, state)).catch((cause) => {
      setError(`Audio playback failed: ${cause.message}`);
    });
  }, [state]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  // Lock-screen / notification controls. The handlers are Effect Events: they always see
  // the latest play(), but changing it doesn't re-run the effect. The effect re-runs only
  // when what the OS should display changes.
  const onMediaPlay = useEffectEvent(() => play());
  const onMediaPause = useEffectEvent(() => pause());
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
    });
  }, [state.playing, labelsKey]);

  function pause() {
    dispatch({ type: "pause" });
  }

  async function play() {
    try {
      engineRef.current ??= createAudioEngine({
        // The browser stopped the audio (a call, another app): show it as paused, so the
        // button offers Play rather than a Pause that does nothing.
        onInterruption: () => dispatch({ type: "pause" }),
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
    setMasterVolume: (volume) => dispatch({ type: "setMasterVolume", volume }),
    setMasterBalance: (balance) => dispatch({ type: "setMasterBalance", balance }),
    toggleSound: (id) => dispatch({ type: "toggleSound", id }),
    setSoundVolume: (id, volume) => dispatch({ type: "setSoundVolume", id, volume }),
    setSoundBalance: (id, balance) => dispatch({ type: "setSoundBalance", id, balance }),
    setSoundFrequency: (id, frequency) => dispatch({ type: "setSoundFrequency", id, frequency }),
    setSoundFilter: (id, filter) => dispatch({ type: "setSoundFilter", id, filter }),
  };
}
