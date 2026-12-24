import { useEffect, useLayoutEffect, useRef } from "react";
import { createDialView, INSET_PX } from "./dial-view";
import { RangeInput } from "./RangeInput";
import { snapToScale } from "./scales";
import { useDrag } from "./use-drag";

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
 * @param {(value: number) => void} props.onReset back to where the value has no effect
 * @param {import("./use-history").Steps} props.steps
 * @param {() => void} props.onUndo
 * @param {() => void} props.onRedo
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
  steps,
  onUndo,
  onRedo,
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
      (element) => (element.clientWidth - 2 * INSET_PX) / Math.max(max - scale.min, 1e-6),
    ),
  );
  const tape = useDrag(dragOptions("tape", () => scale.px));
  const canReset = scale.rest !== undefined && value !== scale.rest;

  return (
    <section
      ref={rootRef}
      aria-label="In hand"
      className="instrument"
      data-unlit={on ? undefined : ""}
    >
      <div className="say">
        <div className="say-words">
          <h2 data-part="title" className="say-title" />
          <output data-part="number" aria-live="off" className="say-number" />
        </div>
        <div className="say-steps">
          {canReset && (
            <button type="button" onClick={() => onReset(scale.rest)}>
              {scale.restName}
            </button>
          )}
          {steps.future.length > 0 && (
            <button
              type="button"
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
      <div className="rail" data-testid="rail" aria-hidden="true" {...rail}>
        <div className="rail-line" />
        <div data-part="lead" className="rail-lead" />
        <div data-part="knot" className="knot" />
      </div>
      <canvas data-part="fan" aria-hidden="true" className="fan" />
      <div className="tape" {...tape}>
        <RangeInput
          label={`${label}, fine`}
          scale={scale}
          max={max}
          value={value}
          fine
          onChange={onStep}
        />
        <canvas data-part="tape" aria-hidden="true" />
        <div data-part="pin" aria-hidden="true" className="pin" />
      </div>
      {children}
    </section>
  );
}
