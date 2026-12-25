import { useRef } from "react";
import { clamp } from "@/lib/audio/params";
import { INSET_PX } from "./scale-view";
import { snapToScale } from "./scales";
import { useDrag } from "./use-drag";

/** Wheel travel for one step; a notch of a mouse wheel is usually 100 or 120. */
const WHEEL_PX = 100;

/**
 * What a bar and its scale do with the value that they show. Built in `Mixer.jsx`.
 *
 * @typedef {object} Binding
 * @property {import("./facets").HeldValue} held
 * @property {boolean} isHeld
 * @property {"bar" | "tape" | null} dragging what of it is being dragged now
 * @property {() => void} onTake
 * @property {(dragging: "bar" | "tape" | null) => void} onDragging
 * @property {(value: number) => void} onChange
 * @property {(from: number, to: number) => void} onChanged after a drag
 * @property {(value: number) => void} onStep a change by key or wheel, in one step
 */

/**
 * The pointer handlers of a bar (`"bar"`: its width is the whole range) or of the fine scale
 * (`"tape"`).
 *
 * @param {"bar" | "tape"} kind
 * @param {Binding} binding
 * @param {(element: HTMLElement) => boolean} [ignores] see `useDrag`
 */
export function useValueDrag(kind, binding, ignores) {
  const { held, onTake, onDragging, onChange, onChanged } = binding;
  const { key, scale, max, value } = held;
  return useDrag({
    target: key,
    value,
    min: scale.min,
    max,
    pxPerUnit: (element) =>
      kind === "tape" ? scale.px : (element.clientWidth - 2 * INSET_PX) / (scale.max - scale.min),
    snap: (next, from) => snapToScale(scale, next, from),
    onStart() {
      onTake();
      onDragging(kind);
    },
    onMove: onChange,
    onEnd(from, to) {
      onDragging(null);
      if (from !== null) onChanged(from, to);
    },
    ignores,
  });
}

/** A mouse wheel over the fine scale moves it a step at a time. @param {Binding} binding */
export function useWheelSteps({ held, onStep }) {
  const travel = useRef(0);
  /** @param {import("react").WheelEvent} event */
  return function handleWheel(event) {
    const { scale, max, value } = held;
    // Firefox counts a mouse wheel in lines, about 3 for each notch.
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_PX / 3 : 1;
    travel.current += (event.deltaX - event.deltaY) * unit;
    const steps = Math.trunc(travel.current / WHEEL_PX);
    if (steps === 0) return;
    travel.current -= steps * WHEEL_PX;
    onStep(clamp(snapToScale(scale, value + steps * scale.step, value), scale.min, max));
  };
}
