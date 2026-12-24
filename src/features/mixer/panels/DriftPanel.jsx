import { useState } from "react";
import { DRIFT_LIMITS, DRIFT_SHAPE } from "@/lib/audio/constants";
import { DRIFT_NAMES } from "../facets";
import { Instrument } from "../Instrument";
import { OneThing } from "../OneThing";
import { Panel } from "./Panel";

const PARTS = /** @type {(keyof typeof DRIFT_NAMES)[]} */ (Object.keys(DRIFT_NAMES));

/**
 * Gentle drift: on or off, how far and how often it moves, and from side to side. Setting
 * one of these turns it on, since there would be nothing to hear otherwise.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {boolean} props.on
 * @param {(on: boolean) => void} props.onToggle
 * @param {import("@/lib/audio/drift").DriftShape} props.shape
 * @param {() => void} props.onOriginal puts all three back as they were first made
 * @param {(part: keyof typeof DRIFT_NAMES) => object} props.bind the instrument's props for a part
 * @param {"rail" | "tape" | "thread" | null} props.dragging
 * @param {(dragging: "rail" | "tape" | null) => void} props.onDragging
 */
export function DriftPanel({ open, onClose, on, onToggle, ...drift }) {
  return (
    <Panel
      open={open}
      title="Gentle drift"
      titled={false}
      onClose={onClose}
      action={
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Gentle drift"
          onClick={() => onToggle(!on)}
        >
          <span aria-hidden="true" className="panel-state">
            {on ? "On" : "Off"}
          </span>
        </button>
      }
    >
      <Drift on={on} {...drift} />
    </Panel>
  );
}

function Drift({ on, shape, onOriginal, bind, dragging, onDragging }) {
  const [part, setPart] = useState(PARTS[0]);
  const changed = PARTS.some((name) => shape[name] !== DRIFT_SHAPE[name]);
  return (
    <OneThing
      above={<DriftWave on={on} shape={shape} />}
      below={
        changed ? (
          <button type="button" onClick={onOriginal} className="quiet-word panel-arrive">
            Back to the original drift
          </button>
        ) : (
          <p className="quiet-note">
            Each sound&apos;s level wanders a little, slowly, so the mix never sounds frozen.
          </p>
        )
      }
    >
      <Instrument only {...bind(part)} dragging={dragging} onDragging={onDragging}>
        <div role="group" aria-label="What to set" className="ways">
          {PARTS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === part}
              onClick={() => setPart(name)}
            >
              {DRIFT_NAMES[name]}
            </button>
          ))}
        </div>
      </Instrument>
    </OneThing>
  );
}

/** One wave of the picture, px, and how many are drawn: enough for the widest screen. */
const WAVE = { length: 160, count: 24, middle: 30 };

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
