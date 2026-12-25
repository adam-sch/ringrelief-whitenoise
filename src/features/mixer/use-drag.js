import { useEffect, useEffectEvent, useRef } from "react";
import { clamp } from "@/lib/audio/params";
import { isScrollAfterAll, readDirection, valueAtLift } from "./drag";

/** How much of the trail is kept, ms. */
const TRAIL_MS = 500;

/**
 * Pointer handlers for an element that is dragged sideways to set a value. Touching it
 * changes nothing, and a drag the browser takes over to scroll puts the value back.
 *
 * What a touch in progress needs is in a ref, since moving a finger shouldn't render by
 * itself. The value a drag started from comes from the render before it.
 *
 * @param {object} options
 * @param {string} options.target what is set; if it becomes something else during a drag, or
 *   goes away, the drag ends there
 * @param {number} options.value now
 * @param {number} options.min
 * @param {number} options.max
 * @param {(element: HTMLElement) => number} options.pxPerUnit finger travel for one unit
 * @param {(value: number, from: number) => number} options.snap applied when it is let go
 * @param {() => void} options.onStart
 * @param {(value: number) => void} options.onMove
 * @param {(from: number | null, to?: number) => void} options.onEnd with the values from
 *   before and after the drag, or null if it was undone or cut short
 * @param {(element: HTMLElement) => boolean} [options.ignores] true for a touch that was
 *   meant for something else, such as a row that is still moving
 */
export function useDrag({
  target,
  value,
  min,
  max,
  pxPerUnit,
  snap,
  onStart,
  onMove,
  onEnd,
  ignores = () => false,
}) {
  const drag = useRef(
    /** @type {{ pointerId: number, startX: number, startY: number, x: number, from: number, value: number, scale: number, farthest: number, state: "waiting" | "drag" | "other", trail: import("./drag").TrailPoint[] } | null} */ (
      null
    ),
  );

  const letGo = useEffectEvent(() => {
    if (drag.current?.state === "drag") onEnd(null);
    drag.current = null;
  });
  useEffect(() => () => letGo(), [target]);

  function undo() {
    const { from } = drag.current;
    drag.current = null;
    onMove(from);
    onEnd(null);
  }

  /** @param {import("react").PointerEvent<HTMLElement>} event */
  function onPointerDown(event) {
    if (!event.isPrimary || event.button !== 0) return;
    if (drag.current?.state === "drag") undo(); // the end of the last one never arrived
    if (ignores(event.currentTarget)) {
      drag.current = null;
      return;
    }
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      from: value,
      value,
      scale: 1,
      farthest: 0,
      state: "waiting",
      trail: [],
    };
  }

  /** @param {import("react").PointerEvent<HTMLElement>} event */
  function onPointerMove(event) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId || current.state === "other") return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (current.state === "waiting") {
      current.state = readDirection(dx, dy);
      if (current.state !== "drag") return;
      current.x = event.clientX; // start from here, so finding out was no jump
      current.scale = pxPerUnit(event.currentTarget);
      current.trail.push({ time: event.timeStamp, x: event.clientX, value: current.value });
      event.currentTarget.setPointerCapture?.(event.pointerId);
      onStart();
      return;
    }
    current.farthest = Math.max(current.farthest, Math.abs(dx));
    if (isScrollAfterAll(dx, dy, current.farthest)) {
      undo();
      return;
    }
    current.value = clamp(current.value + (event.clientX - current.x) / current.scale, min, max);
    current.x = event.clientX;
    current.trail.push({ time: event.timeStamp, x: event.clientX, value: current.value });
    while (current.trail.length > 2 && current.trail[1].time < event.timeStamp - TRAIL_MS) {
      current.trail.shift();
    }
    onMove(current.value);
  }

  /** @param {import("react").PointerEvent<HTMLElement>} event */
  function onPointerUp(event) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.state !== "drag") return;
    const next = clamp(snap(valueAtLift(current.trail, event.timeStamp), current.from), min, max);
    onMove(next);
    onEnd(current.from, next);
  }

  /** @param {import("react").PointerEvent<HTMLElement>} event */
  function onPointerCancel(event) {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (drag.current.state === "drag") undo();
    else drag.current = null;
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
