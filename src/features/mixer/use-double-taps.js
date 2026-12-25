import { useEffect } from "react";

/** A second tap may come this long after the first and still belong to it, ms. */
export const DOUBLE_TAP_MS = 500;

/** So far apart two taps may be, px. */
const NEAR_PX = 28;

const TARGETS = "button, a, input, label, [data-bar]";

/**
 * Taps by feel are often double. If the first one has put something else under the finger (a
 * sheet closed, a row came or went), the second must not hit that. A second tap on the same
 * control counts as ever, unless the control is marked with `data-once`.
 *
 * This is for what can't have a place of its own. Whatever can, should: then a second tap
 * does nothing, however late it comes.
 */
export function useDoubleTaps() {
  useEffect(() => {
    let last = { time: -Infinity, x: 0, y: 0, target: /** @type {Element | null} */ (null) };
    /** @param {PointerEvent} event */
    function handleClick(event) {
      if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
      const { timeStamp: time, clientX: x, clientY: y } = event;
      const target = /** @type {Element} */ (event.target).closest(TARGETS);
      const isSecond =
        time - last.time < DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) < NEAR_PX;
      if (isSecond && (target !== last.target || target?.hasAttribute("data-once"))) {
        event.preventDefault();
        event.stopPropagation();
        last.time = time; // somebody who goes on tapping has still not looked
        return;
      }
      last = { time, x, y, target };
    }
    // Before React hears of it.
    document.addEventListener("click", handleClick, { capture: true });
    return () => document.removeEventListener("click", handleClick, { capture: true });
  }, []);
}
