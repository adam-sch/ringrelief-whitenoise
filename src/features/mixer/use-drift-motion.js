import { useEffect, useEffectEvent } from "react";
import { watchResting } from "./use-rest";

/** How often the bars follow the drift, ms; CSS eases between two looks. */
const LOOK_MS = 500;

/**
 * Lets the bars brighten and darken with the drift that is really playing, read from the audio
 * engine. Written to the elements directly: it is only for show, so React needn't render.
 *
 * At rest the bars stand still at their level. Nobody looks, and a transition that runs all
 * night keeps the phone drawing.
 *
 * @param {import("react").RefObject<HTMLElement | null>} rootRef holds elements marked with
 *   `data-drift`, a sound's id
 * @param {boolean} drifting
 * @param {() => Record<string, number>} readDrift each sound's gain from drift, 1 for none
 */
export function useDriftMotion(rootRef, drifting, readDrift) {
  const follow = useEffectEvent((/** @type {Record<string, number>} */ levels) => {
    for (const element of rootRef.current?.querySelectorAll("[data-drift]") ?? []) {
      element.style.setProperty("--drift", String(levels[element.dataset.drift] ?? 1));
    }
  });
  const look = useEffectEvent(() => {
    if (!document.hidden) follow(readDrift());
  });
  useEffect(() => {
    if (!drifting) return;
    let timer;
    const unwatch = watchResting((isResting) => {
      clearInterval(timer);
      if (isResting) {
        follow({});
        return;
      }
      look();
      timer = setInterval(() => look(), LOOK_MS);
    });
    return () => {
      unwatch();
      clearInterval(timer);
      follow({});
    };
  }, [drifting]);
}
