import { useEffect, useEffectEvent, useState } from "react";
import { createSafeStorage } from "./safe-storage";
import { loadSavedMixes, MIXES_STORAGE_KEY, updateSavedMixes } from "./saved-mixes";
import { loadStars, STARS_STORAGE_KEY, updateStars } from "./sound-browser";

/**
 * The saved mixes and stars, kept in step with localStorage, which every tab of the app
 * shares. A change is applied to what storage holds at that moment, not to this tab's
 * copy, so tabs don't undo each other's changes; and this tab's copy follows changes made
 * in other tabs through the browser's `storage` event (it fires only in the *other* tabs).
 *
 * @param {() => void} [onOtherTabChange] called after another tab changed mixes or stars
 */
export function useSavedData(onOtherTabChange) {
  // useState rather than a ref: the lazy initializer creates it once, before first use.
  const [storage] = useState(() => createSafeStorage());
  const [savedMixes, setSavedMixes] = useState(() => loadSavedMixes(storage));
  const [stars, setStars] = useState(() => loadStars(storage));
  /** What the last attempt to save each thing came to; missing means not tried yet. */
  const [saved, setSaved] = useState(
    /** @type {{ mixer?: boolean, mixes?: boolean, stars?: boolean }} */ ({}),
  );

  const handleOtherTabChange = useEffectEvent(() => onOtherTabChange?.());
  useEffect(() => {
    /** @param {StorageEvent} event */
    function handleStorage(event) {
      // A null key means the whole storage was cleared.
      const mixesChanged = event.key === null || event.key === MIXES_STORAGE_KEY;
      const starsChanged = event.key === null || event.key === STARS_STORAGE_KEY;
      if (mixesChanged) setSavedMixes(loadSavedMixes(storage));
      if (starsChanged) setStars(loadStars(storage));
      if (mixesChanged || starsChanged) handleOtherTabChange();
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [storage]);

  /** @param {"mixer" | "mixes" | "stars" | "volumeCap"} what @param {boolean} ok */
  function reportSaved(what, ok) {
    setSaved((current) => (current[what] === ok ? current : { ...current, [what]: ok }));
  }

  return {
    storage,
    savedMixes,
    /** @param {Parameters<typeof updateSavedMixes>[0]} change */
    changeSavedMixes(change) {
      const result = updateSavedMixes(change, storage);
      setSavedMixes(result.mixes);
      reportSaved("mixes", result.saved);
    },
    stars,
    /** @param {Parameters<typeof updateStars>[0]} change */
    changeStars(change) {
      const result = updateStars(change, storage);
      setStars(result.stars);
      reportSaved("stars", result.saved);
    },
    reportSaved,
    /** Whether something the user changed is missing from storage. */
    savingFailed: Object.values(saved).includes(false),
  };
}
