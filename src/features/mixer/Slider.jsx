import { useEffect, useRef, useState } from "react";
import { clamp } from "@/lib/audio/params";
import { dragValue, HOLD, isDrag, precisionAt, roundToStep, valueBeforeLift } from "./slider-drag";

/** Space the handle needs at each end of the rail, px. Matches `--slider-inset`. */
const INSET_PX = 14;

/**
 * A slider that runs edge to edge across the screen and is made for exact settings:
 *
 * - Touching it never changes the value; only a horizontal drag does, by the distance
 *   dragged. A page scroll that starts on it leaves the value alone.
 * - Moving the finger away from it while dragging makes the drag 5, then 20 times finer,
 *   and a ruler under the rail stretches to show the new scale. Holding it still during
 *   a plain drag makes the rest of the drag 10 times finer.
 * - The small roll of a finger as it lifts doesn't count.
 *
 * A native range input stays underneath for the keyboard and screen readers. It doesn't
 * take part in pointer input, because native sliders jump to wherever they are touched.
 *
 * @param {object} props
 * @param {string} props.id of the input, for its label
 * @param {number} props.min
 * @param {number} props.max
 * @param {number} props.step for plain drags and the arrow keys
 * @param {number} [props.fineStep] for fine drags, and the arrow keys with Shift
 * @param {number} props.tick distance between the ruler's marks
 * @param {number} props.value
 * @param {string} props.valueText the value in words, e.g. "20% left"
 * @param {(value: number) => void} props.onChange
 * @param {(value: number) => number} [props.snap] pulls values near a resting point to it;
 *   not applied to fine input
 * @param {number} [props.origin] where the filled part starts (default `min`)
 */
export function Slider({
  id,
  min,
  max,
  step,
  fineStep = step,
  tick,
  value,
  valueText,
  onChange,
  snap = (next) => next,
  origin = min,
}) {
  /** The touch in progress. A ref: moving a finger shouldn't render by itself. */
  const drag = useRef(
    /** @type {{ pointerId: number, x: number, startX: number, startY: number, startValue: number, value: number, travel: number, moving: boolean, held: boolean, restX: number, restY: number, trail: import("./slider-drag").TrailPoint[] } | null} */ (
      null
    ),
  );
  /** Set while dragging: how fine, and px per unit for the ruler. */
  const [scale, setScale] = useState(
    /** @type {{ precision: number, pxPerUnit: number } | null} */ (null),
  );

  const holdTimer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined));
  useEffect(() => () => clearTimeout(holdTimer.current), []);

  /** @param {number} next */
  function change(next) {
    if (next !== value) onChange(next);
  }

  /** @param {import("react").PointerEvent<HTMLDivElement>} event */
  function handlePointerDown(event) {
    if (!event.isPrimary || event.button !== 0) return;
    endDrag(); // in case the end of the last one never arrived
    const travel = event.currentTarget.getBoundingClientRect().width - 2 * INSET_PX;
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      startX: event.clientX,
      startY: event.clientY,
      startValue: value,
      value,
      travel: Math.max(travel, 1),
      moving: false,
      held: false,
      restX: event.clientX,
      restY: event.clientY,
      trail: [],
    };
  }

  /** @param {number} precision */
  function showPrecision(precision) {
    if (scale?.precision === precision) return;
    setScale({ precision, pxPerUnit: (drag.current.travel / (max - min)) * precision });
  }

  /** Restarts the wait for a still finger whenever it moves on. @param {number} dy */
  function watchForHold(event, dy) {
    const current = drag.current;
    const moved = Math.hypot(event.clientX - current.restX, event.clientY - current.restY);
    if (holdTimer.current !== undefined && moved <= HOLD.within) return;
    current.restX = event.clientX;
    current.restY = event.clientY;
    clearTimeout(holdTimer.current);
    if (current.held || precisionAt(dy) > 1) return; // already fine
    holdTimer.current = setTimeout(() => {
      current.held = true;
      showPrecision(HOLD.precision);
    }, HOLD.ms);
  }

  /** @param {import("react").PointerEvent<HTMLDivElement>} event */
  function handlePointerMove(event) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    const dy = event.clientY - current.startY;
    if (!current.moving) {
      if (!isDrag(event.clientX - current.startX, dy)) return;
      current.moving = true;
      current.x = event.clientX; // start from here, so crossing the threshold is no jump
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    watchForHold(event, dy);
    const precision = Math.max(precisionAt(dy), current.held ? HOLD.precision : 1);
    current.value = dragValue({
      ...current,
      dx: event.clientX - current.x,
      min,
      max,
      precision,
    });
    current.x = event.clientX;
    showPrecision(precision);
    const next =
      precision === 1
        ? snap(roundToStep(current.value, step))
        : roundToStep(current.value, fineStep);
    current.trail.push({ time: event.timeStamp, x: event.clientX, value: next });
    change(next);
  }

  function endDrag() {
    clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
    drag.current = null;
    setScale(null);
  }

  /** @param {import("react").PointerEvent<HTMLDivElement>} event */
  function handlePointerUp(event) {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (drag.current.moving) {
      change(valueBeforeLift(drag.current.trail, event.timeStamp) ?? value);
    }
    endDrag();
  }

  /** The browser took the touch over, to scroll the page: undo whatever it changed. */
  function handlePointerCancel() {
    if (drag.current?.moving) change(drag.current.startValue);
    endDrag();
  }

  /** @param {import("react").KeyboardEvent<HTMLInputElement>} event */
  function handleKeyDown(event) {
    const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const by = event.shiftKey ? fineStep : step;
    change(clamp(roundToStep(value + direction * by, fineStep), min, max));
  }

  const position = (at) => (at - min) / (max - min);
  const fine = scale !== null && scale.precision > 1;

  return (
    <div
      className="slider"
      data-dragging={scale ? "" : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={{
        "--at": position(value),
        "--from": Math.min(position(value), position(origin)),
        "--to": Math.max(position(value), position(origin)),
        // From the lowest value, the filled part comes in from the edge of the screen.
        "--lead": origin === min ? "var(--slider-inset)" : "0px",
      }}
    >
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={fineStep}
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => change(snap(event.target.valueAsNumber))}
        onKeyDown={handleKeyDown}
      />
      <div aria-hidden="true" className="slider-rail">
        <div className="slider-fill" />
        {fine && (
          <div
            className="slider-ruler"
            style={{
              "--tick": `${tick * scale.pxPerUnit}px`,
              "--shift": `${-((value - min) % tick) * scale.pxPerUnit}px`,
            }}
          />
        )}
        <div className="slider-handle" />
      </div>
      {fine && (
        <span aria-hidden="true" className="slider-precision">
          {scale.precision}× finer
        </span>
      )}
    </div>
  );
}
