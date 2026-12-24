import { useEffect, useLayoutEffect, useRef } from "react";
import { clamp } from "@/lib/audio/params";
import { createDialView, INSET_PX } from "./dial-view";
import { RangeInput } from "./RangeInput";
import { snapToScale } from "./scales";
import { useDrag } from "./use-drag";

/** @type {import("./use-history").Steps} */
const NO_STEPS = Object.freeze({ past: [], future: [] });

/** Wheel travel for one step; a notch of a mouse wheel is usually 100 or 120. */
const WHEEL_PX = 100;

/**
 * The one place where a value is set exactly, whatever it belongs to: its name and number,
 * a full-width rail for the whole range, and below it a fine scale that shows a small piece
 * of the rail much enlarged. The fan of lines between them says which piece.
 *
 * React renders the parts; `dial-view.js` draws in them. The layout effect hands it every
 * new value before the browser paints, so the picture never lags behind the finger.
 *
 * @param {object} props
 * @param {import("./facets").HeldValue} props.held
 * @param {"rail" | "tape" | "thread" | null} props.dragging what is being dragged now
 * @param {(dragging: "rail" | "tape" | null) => void} props.onDragging
 * @param {(value: number) => void} props.onChange
 * @param {(from: number, to: number) => void} props.onChanged after a drag
 * @param {(value: number) => void} props.onStep a change by key or button, in one step
 * @param {(value: number) => void} [props.onReset] back to where the value has no effect
 * @param {import("./use-history").Steps} [props.steps]
 * @param {() => void} [props.onUndo]
 * @param {() => void} [props.onRedo]
 * @param {boolean} [props.only] nothing else on the screen sets this value, so the arrow keys
 *   take larger steps, and the smallest with Shift
 * @param {string} [props.region] makes it a landmark with this name
 * @param {import("react").ReactNode} [props.aside] beside the number, instead of the steps
 * @param {import("react").ReactNode} props.children the choices under the fine scale
 */
export function Instrument({
  held,
  dragging,
  onDragging,
  onChange,
  onChanged,
  onStep,
  onReset,
  steps = NO_STEPS,
  onUndo,
  onRedo,
  only = false,
  region,
  aside,
  children,
}) {
  const { key, title, label, scale, max, value, on } = held;
  const rootRef = useRef(/** @type {HTMLElement | null} */ (null));
  const viewRef = useRef(/** @type {ReturnType<typeof createDialView> | null} */ (null));

  useLayoutEffect(() => {
    const view = createDialView(rootRef.current);
    viewRef.current = view;
    return () => view.destroy();
  }, []);

  useLayoutEffect(() => {
    // A thread or the rail move the knot by the same distance, so they look the same here.
    const kind = dragging === "thread" ? "rail" : dragging;
    viewRef.current.show({ key, title, scale, max, value, dragging: kind });
  }, [key, title, scale, max, value, dragging]);

  useEffect(() => {
    const redraw = () => viewRef.current?.redraw();
    document.fonts?.ready.then(redraw);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(redraw);
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  /** @param {"rail" | "tape"} kind @param {(element: HTMLElement) => number} pxPerUnit */
  const dragOptions = (kind, pxPerUnit) => ({
    target: key,
    value,
    min: scale.min,
    max,
    pxPerUnit,
    snap: (next, from) => snapToScale(scale, next, from),
    onStart: () => onDragging(kind),
    onMove: onChange,
    onEnd: (from, to) => {
      onDragging(null);
      if (from !== null) onChanged(from, to);
    },
  });
  const rail = useDrag(
    dragOptions(
      "rail",
      (element) => (element.clientWidth - 2 * INSET_PX) / (scale.max - scale.min),
    ),
  );
  const tape = useDrag(dragOptions("tape", () => scale.px));
  const wheel = useRef(0);

  /** A mouse wheel moves the fine scale a step at a time. */
  function handleWheel(event) {
    // Firefox counts a mouse wheel in lines, about 3 for each notch.
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_PX / 3 : 1;
    wheel.current += (event.deltaX - event.deltaY) * unit;
    const stepsMoved = Math.trunc(wheel.current / WHEEL_PX);
    if (stepsMoved === 0) return;
    wheel.current -= stepsMoved * WHEEL_PX;
    onStep(clamp(snapToScale(scale, value + stepsMoved * scale.step, value), scale.min, max));
  }

  const canReset = scale.rest !== undefined && value !== scale.rest;

  return (
    <section
      ref={rootRef}
      aria-label={region}
      className="instrument"
      data-unlit={on ? undefined : ""}
    >
      <div className="say">
        <div className="say-words">
          <h2 data-part="title" className="say-title" />
          <output data-part="number" aria-live="off" className="say-number" />
        </div>
        <div className="say-steps">
          {aside}
          {canReset && (
            <button type="button" className="say-rest" onClick={() => onReset(scale.rest)}>
              {scale.restName}
            </button>
          )}
          {steps.future.length > 0 && (
            <button
              type="button"
              className="say-redo"
              onClick={onRedo}
              aria-label={`Redo to ${scale.text(steps.future.at(-1))}`}
            >
              Redo
            </button>
          )}
          {steps.past.length > 0 && (
            <button
              type="button"
              onClick={onUndo}
              aria-label={`Undo to ${scale.text(steps.past.at(-1))}`}
            >
              Undo
            </button>
          )}
        </div>
      </div>
      <div
        className="rail"
        data-testid="rail"
        aria-hidden="true"
        data-limited={max < scale.max ? "" : undefined}
        style={{ "--limit": (max - scale.min) / (scale.max - scale.min) }}
        {...rail}
      >
        <div className="rail-line" />
        <div data-part="lead" className="rail-lead" />
        <div data-part="knot" className="knot" />
      </div>
      <canvas data-part="fan" aria-hidden="true" className="fan" />
      <div className="tape" onWheel={handleWheel} {...tape}>
        <RangeInput
          label={only ? label : `${label}, fine`}
          scale={scale}
          max={max}
          value={value}
          fine={!only}
          onChange={onStep}
        />
        <canvas data-part="tape" aria-hidden="true" />
        <div data-part="pin" aria-hidden="true" className="pin" />
      </div>
      {children}
    </section>
  );
}
