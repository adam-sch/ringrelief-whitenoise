import { useEffect, useEffectEvent, useRef } from "react";
import { saveMixerState } from "./mixer-storage";

/** How long the mix must stay unchanged before it is written. */
export const SAVE_DELAY_MS = 300;

/**
 * Saves the current mix a moment after the last change, so dragging a slider doesn't
 * write on every step, and at once when the page is hidden or left: on a phone that can be
 * the last thing the page gets to do.
 *
 * Nothing is written until the user changes something. Opening the page must not rewrite
 * the stored mix, because that would drop sounds this version of the app doesn't know.
 *
 * @param {import("./mixer-state").MixerState} state
 * @param {import("./safe-storage").TextStorage} storage
 * @param {(saved: boolean) => void} onSaved called after each write, with whether it worked
 */
export function usePersistedMix(state, storage, onSaved) {
  /** The state storage already reflects: at first, the one loaded from it. */
  const storedRef = useRef(state);

  // An Effect Event always sees the latest state, without re-running the effects below.
  const save = useEffectEvent(() => {
    if (isSameMix(state, storedRef.current)) return;
    const saved = saveMixerState(state, storage);
    if (saved) storedRef.current = state;
    onSaved(saved);
  });

  const { masterVolume, masterBalance, drift, driftShape, sounds } = state;
  useEffect(() => {
    // Every change restarts the wait: React runs the cleanup before the next effect.
    const timer = setTimeout(() => save(), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [masterVolume, masterBalance, drift, driftShape, sounds]);

  useEffect(() => {
    const saveNow = () => save();
    const saveIfHidden = () => {
      if (document.visibilityState === "hidden") save();
    };
    window.addEventListener("pagehide", saveNow);
    document.addEventListener("visibilitychange", saveIfHidden);
    return () => {
      window.removeEventListener("pagehide", saveNow);
      document.removeEventListener("visibilitychange", saveIfHidden);
    };
  }, []);
}

/**
 * Whether two states hold the same mix, leaving out whether it is playing. The reducer
 * makes a new `sounds` object for every change, so comparing references is enough.
 *
 * @param {import("./mixer-state").MixerState} a
 * @param {import("./mixer-state").MixerState} b
 */
function isSameMix(a, b) {
  return (
    a.masterVolume === b.masterVolume &&
    a.masterBalance === b.masterBalance &&
    a.drift === b.drift &&
    a.driftShape === b.driftShape &&
    a.sounds === b.sounds
  );
}
