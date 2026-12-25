import { useEffect, useEffectEvent } from "react";

/** A bar that has opened in its row closes when nobody has touched anything for this long, ms. */
export const LET_GO_AFTER_MS = 14_000;

/** With the keyboard on one of these, somebody is still setting it. */
const IN_USE = ":is(.dial, [data-open]) input:focus-visible";

/**
 * Lets go of the bar in hand after a while. Not while a finger is down, and not while its
 * slider has the keyboard: someone who uses one can't see that it is about to go.
 *
 * @param {string | null} heldKey null while there is nothing to let go of
 * @param {() => void} onLetGo
 */
export function useLetGo(heldKey, onLetGo) {
  const letGo = useEffectEvent(() => onLetGo());
  useEffect(() => {
    if (heldKey === null) return;
    const fingers = new Set();
    let timer;
    function wait() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (fingers.size > 0 || document.querySelector(IN_USE)) wait();
        else letGo();
      }, LET_GO_AFTER_MS);
    }
    const down = (event) => {
      fingers.add(event.pointerId);
      wait();
    };
    const up = (event) => {
      fingers.delete(event.pointerId);
      wait();
    };
    const handlers = { pointerdown: down, pointerup: up, pointercancel: up, keydown: wait };
    wait();
    for (const [name, handler] of Object.entries(handlers)) {
      window.addEventListener(name, handler, { passive: true, capture: true });
    }
    return () => {
      clearTimeout(timer);
      for (const [name, handler] of Object.entries(handlers)) {
        window.removeEventListener(name, handler, { capture: true });
      }
    };
  }, [heldKey]);
}
