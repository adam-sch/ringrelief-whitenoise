import { useEffect } from "react";

/**
 * Marks the page with `data-keys` while it is used with a keyboard, for the frame around the
 * slider that has the focus. `:focus-visible` isn't enough: opening a sound moves the focus
 * to its slider, and the browser shows the frame then even after a touch.
 */
export function useKeysInUse() {
  useEffect(() => {
    const { dataset } = document.documentElement;
    const byKey = () => (dataset.keys = "");
    const byTouch = () => delete dataset.keys;
    window.addEventListener("keydown", byKey, { capture: true, passive: true });
    window.addEventListener("pointerdown", byTouch, { capture: true, passive: true });
    return () => {
      window.removeEventListener("keydown", byKey, { capture: true });
      window.removeEventListener("pointerdown", byTouch, { capture: true });
      byTouch();
    };
  }, []);
}
