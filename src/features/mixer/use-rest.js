import { useEffect } from "react";

/** Without a touch for this long while playing, the controls dim, ms. */
export const REST_AFTER_MS = 60_000;

/** The click that belongs to a touch comes a moment after the finger is lifted, ms. */
export const WAKING_MS = 350;

/**
 * Tells whether the page rests: now, and whenever that changes. For what would go on moving.
 *
 * @param {(isResting: boolean) => void} listener
 * @returns {() => void} stops it
 */
export function watchResting(listener) {
  const root = document.documentElement;
  let last = root.dataset.resting !== undefined;
  const observer = new MutationObserver(() => {
    const now = root.dataset.resting !== undefined;
    if (now === last) return;
    last = now;
    listener(now);
  });
  observer.observe(root, { attributeFilter: ["data-resting"] });
  listener(last);
  return () => observer.disconnect();
}

/**
 * Marks the page for the styles: `data-playing` while playing, and `data-resting` once
 * nobody has touched it for a while, when the words dim and leave the bars and Play.
 * They stay dim when the sleep timer stops the sound, so the room doesn't get brighter.
 *
 * The first touch only brings them back, so that nothing is changed by feel in the dark:
 * until its click has come, `data-waking` lets it through to Play alone (layout.css). A
 * key does what it normally does as well.
 *
 * @param {boolean} playing
 */
export function useRest(playing) {
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (playing) dataset.playing = "";
    let restTimer;
    let wakingTimer;
    function wake() {
      delete dataset.resting;
      clearTimeout(restTimer);
      if (!playing) return;
      restTimer = setTimeout(() => {
        dataset.resting = "";
      }, REST_AFTER_MS);
    }
    function handleDown() {
      if (dataset.resting !== undefined) dataset.waking = "";
      wake();
    }
    function handleUp() {
      if (dataset.waking === undefined) return;
      clearTimeout(wakingTimer);
      wakingTimer = setTimeout(() => delete dataset.waking, WAKING_MS);
    }
    if (playing) wake();
    const handlers = {
      pointerdown: handleDown,
      pointerup: handleUp,
      pointercancel: handleUp,
      pointermove: wake,
      keydown: wake,
    };
    for (const [event, handler] of Object.entries(handlers)) {
      window.addEventListener(event, handler, { passive: true });
    }
    return () => {
      clearTimeout(restTimer);
      clearTimeout(wakingTimer);
      for (const [event, handler] of Object.entries(handlers)) {
        window.removeEventListener(event, handler);
      }
      delete dataset.playing;
      delete dataset.waking;
    };
  }, [playing]);

  useEffect(() => () => delete document.documentElement.dataset.resting, []);
}
