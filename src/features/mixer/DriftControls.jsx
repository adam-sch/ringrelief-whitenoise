import { useId } from "react";
import { DRIFT_LIMITS, DRIFT_SHAPE } from "@/lib/audio/constants";
import { driftRange } from "@/lib/audio/drift";
import { ControlRow } from "./ControlRow";
import { Slider } from "./Slider";
import { roundToStep } from "./slider-drag";

/**
 * @param {number} depth
 * @returns {string} e.g. "−4 to +1 dB"
 */
export function describeDepth(depth) {
  const { min, max } = driftRange(depth);
  const db = (value) => Math.abs(roundToStep(value, 0.1));
  return `−${db(min)} to +${db(max)} dB`;
}

const PARTS = Object.keys(DRIFT_SHAPE);

/**
 * Gentle drift: on or off, and while it's on, how far and how often it moves.
 *
 * @param {object} props
 * @param {boolean} props.on
 * @param {(on: boolean) => void} props.onToggle
 * @param {import("@/lib/audio/drift").DriftShape} props.shape
 * @param {(shape: Partial<import("@/lib/audio/drift").DriftShape>) => void} props.onShapeChange
 */
export function DriftControls({ on, onToggle, shape, onShapeChange }) {
  const id = useId();
  const changed = PARTS.some((part) => shape[part] !== DRIFT_SHAPE[part]);
  const depth = Math.round(shape.depth * 100);
  const sides = Math.round(shape.sides * 100);

  return (
    <section aria-label="Gentle drift" className="flex flex-col">
      <label className="flex min-h-11 items-center gap-3 font-medium">
        <input
          type="checkbox"
          checked={on}
          onChange={(event) => onToggle(event.target.checked)}
          aria-describedby={`${id}-hint`}
          className="size-5 accent-fill"
        />
        Gentle drift
      </label>
      <p id={`${id}-hint`} className="pl-8 text-sm text-muted">
        Each sound&apos;s level wanders a little, slowly, so the mix never sounds frozen.
      </p>
      {on && (
        <div className="mt-2 flex flex-col gap-2">
          <ControlRow htmlFor={`${id}-depth`} label="How far" value={describeDepth(shape.depth)}>
            <Slider
              id={`${id}-depth`}
              min={DRIFT_LIMITS.depth.min * 100}
              max={DRIFT_LIMITS.depth.max * 100}
              step={5}
              tick={5}
              value={depth}
              valueText={describeDepth(shape.depth)}
              onChange={(percent) => onShapeChange({ depth: percent / 100 })}
            />
          </ControlRow>
          <ControlRow
            htmlFor={`${id}-seconds`}
            label="How often"
            value={`Every ${shape.seconds} s`}
          >
            <Slider
              id={`${id}-seconds`}
              {...DRIFT_LIMITS.seconds}
              step={1}
              tick={1}
              value={shape.seconds}
              valueText={`Every ${shape.seconds} s`}
              onChange={(seconds) => onShapeChange({ seconds })}
            />
          </ControlRow>
          <ControlRow
            htmlFor={`${id}-sides`}
            label="Side to side"
            value={sides === 0 ? "Off" : `Up to ${sides}%`}
          >
            <Slider
              id={`${id}-sides`}
              min={DRIFT_LIMITS.sides.min * 100}
              max={DRIFT_LIMITS.sides.max * 100}
              step={5}
              fineStep={1}
              tick={5}
              value={sides}
              valueText={sides === 0 ? "Off" : `Up to ${sides}%`}
              onChange={(percent) => onShapeChange({ sides: percent / 100 })}
            />
          </ControlRow>
          {changed && (
            <button
              type="button"
              onClick={() => onShapeChange(DRIFT_SHAPE)}
              className="min-h-11 self-start rounded-md border px-3 text-sm"
            >
              Back to the original drift
            </button>
          )}
        </div>
      )}
    </section>
  );
}
