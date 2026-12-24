import { useEffect } from "react";

/** Without a touch for this long while playing, the controls dim, ms. */
export const REST_AFTER_MS = 60_000;

/**
 * Marks the page for the styles: `data-playing` while playing, and `data-resting` once
 * nobody has touched it for a while, when the controls dim and leave the sky. The first
 * touch only brings them back (loom.css lets it through to Play and Pause alone), so that
 * nothing is changed by feel in the dark. A key does what it normally does as well.
 *
 * @param {boolean} playing
 */
export function useRest(playing) {
  useEffect(() => {
    const root = document.documentElement;
    if (!playing) return;
    root.dataset.playing = "";
    let timer;
    function wake() {
      delete root.dataset.resting;
      clearTimeout(timer);
      timer = setTimeout(() => {
        root.dataset.resting = "";
      }, REST_AFTER_MS);
    }
    wake();
    const events = ["pointerdown", "pointermove", "keydown"];
    for (const event of events) window.addEventListener(event, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, wake);
      delete root.dataset.playing;
      delete root.dataset.resting;
    };
  }, [playing]);
}
