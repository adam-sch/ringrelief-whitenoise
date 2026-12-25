import { useRef } from "react";
import { isEarly } from "./row-room";

/**
 * Tells a touch that was meant for a row from one that was meant for what lay there before
 * the row moved. A click comes only after the finger is lifted, and goes to whatever is there
 * by then, so it counts only if the finger also came down on this element, at rest.
 */
export function useAim() {
  const aimed = useRef(false);
  return {
    /**
     * For `onPointerDown`, or as `ignores` of `useDrag`.
     *
     * @param {HTMLElement} element
     * @returns {boolean} true for a touch that is to be ignored
     */
    ignores(element) {
      aimed.current = !isEarly(element.closest("[data-row]"));
      return !aimed.current;
    },
    /** @param {import("react").MouseEvent} event a click; one without a pointer always counts */
    isAimed(event) {
      const wasAimed = aimed.current;
      aimed.current = false;
      return event.detail === 0 || wasAimed;
    },
  };
}
