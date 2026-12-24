import { useId } from "react";
import { DRIFT_LIMITS, DRIFT_SHAPE } from "@/lib/audio/constants";
import { ControlRow } from "../ControlRow";
import { describeDepth } from "../describe";
import { Slider } from "../Slider";
import { Panel } from "./Panel";

const PARTS = Object.keys(DRIFT_SHAPE);

/**
 * Gentle drift: on or off, and while it's on, how far and how often it moves.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {boolean} props.on
 * @param {(on: boolean) => void} props.onToggle
 * @param {import("@/lib/audio/drift").DriftShape} props.shape
 * @param {(shape: Partial<import("@/lib/audio/drift").DriftShape>) => void} props.onShapeChange
 */
export function DriftPanel({ open, onClose, ...drift }) {
  return (
    <Panel open={open} title="Gentle drift" onClose={onClose}>
      <Drift {...drift} />
    </Panel>
  );
}

function Drift({ on, onToggle, shape, onShapeChange }) {
  const id = useId();
  const changed = PARTS.some((part) => shape[part] !== DRIFT_SHAPE[part]);
  const depth = Math.round(shape.depth * 100);
  const sides = Math.round(shape.sides * 100);
  const howOften = `Every ${shape.seconds} s`;
  const howWide = sides === 0 ? "Off" : `Up to ${sides}%`;

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Gentle drift"
        aria-describedby={`${id}-hint`}
        onClick={() => onToggle(!on)}
        className="panel-switch"
      >
        <span>Drift</span>
        <span aria-hidden="true" className="panel-state">
          {on ? "On" : "Off"}
        </span>
      </button>
      <p id={`${id}-hint`} className="panel-note">
        Each sound&apos;s level wanders a little, slowly, so the mix never sounds frozen.
      </p>
      <DriftWave on={on} shape={shape} />
      {on && (
        <div className="panel-arrive">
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
          <ControlRow htmlFor={`${id}-seconds`} label="How often" value={howOften}>
            <Slider
              id={`${id}-seconds`}
              {...DRIFT_LIMITS.seconds}
              step={1}
              tick={1}
              value={shape.seconds}
              valueText={howOften}
              onChange={(seconds) => onShapeChange({ seconds })}
            />
          </ControlRow>
          <ControlRow htmlFor={`${id}-sides`} label="Side to side" value={howWide}>
            <Slider
              id={`${id}-sides`}
              min={DRIFT_LIMITS.sides.min * 100}
              max={DRIFT_LIMITS.sides.max * 100}
              step={5}
              fineStep={1}
              tick={5}
              value={sides}
              valueText={howWide}
              onChange={(percent) => onShapeChange({ sides: percent / 100 })}
            />
          </ControlRow>
          {changed && (
            <button
              type="button"
              onClick={() => onShapeChange(DRIFT_SHAPE)}
              className="panel-word panel-word-start"
            >
              Back to the original drift
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** One wave of the picture, px, and how many are drawn: enough for the widest screen. */
const WAVE = { length: 160, count: 12, middle: 30 };

/**
 * The drift as a thread that sways: higher waves for further, slower for less often, and
 * leaning from side to side when the sounds do. A picture of the settings, not of what is
 * playing.
 *
 * @param {{ on: boolean, shape: import("@/lib/audio/drift").DriftShape }} props
 */
function DriftWave({ on, shape }) {
  const { length, count, middle } = WAVE;
  const half = length / 2;
  // Smooth half-waves; `t` continues the curve with the mirrored control point.
  const path = `M0 ${middle}q${half / 2} -24 ${half} 0${`t${half} 0`.repeat(count * 2 - 1)}`;
  return (
    <div
      aria-hidden="true"
      className="drift-wave"
      data-on={on ? "" : undefined}
      style={{
        "--height": on ? shape.depth / DRIFT_LIMITS.depth.max : 0,
        "--wave": `${length}px`,
        "--pace": `${shape.seconds * 2}s`,
        "--lean": `${shape.sides * -50}deg`,
      }}
    >
      <svg width={length * count} height={middle * 2}>
        <path d={path} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
