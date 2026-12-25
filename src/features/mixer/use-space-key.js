import { useEffect, useEffectEvent } from "react";

/**
 * Space toggles playback on a desktop, unless focus is on something Space already
 * operates (a button, a text field). A slider has no use for it.
 *
 * @param {() => void} onSpace
 */
export function useSpaceKey(onSpace) {
  const handleSpace = useEffectEvent(() => onSpace());
  useEffect(() => {
    /** @param {KeyboardEvent} event */
    function handleKeyDown(event) {
      if (event.code !== "Space" || event.repeat) return;
      const target = /** @type {HTMLElement} */ (event.target);
      if (
        target.closest?.(
          "button, input:not([type=range]), select, textarea, summary, a, [contenteditable]",
        )
      ) {
        return;
      }
      event.preventDefault();
      handleSpace();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
