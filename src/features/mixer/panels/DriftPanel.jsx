import { DRIFT_SHAPE } from "@/lib/audio/constants";
import { Bar } from "../Bar";
import { DRIFT_NAMES } from "../facets";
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
 * @param {(part: keyof typeof DRIFT_NAMES) => object} props.bind what `Bar` needs for a part
 */
export function DriftPanel({ open, onClose, on, onToggle, shape, onOriginal, bind }) {
  const changed = PARTS.some((name) => shape[name] !== DRIFT_SHAPE[name]);
  return (
    <Panel open={open} title="Gentle drift" onClose={onClose}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Gentle drift"
        onClick={() => onToggle(!on)}
        className="panel-switch"
      >
        <span>
          Each sound&apos;s level wanders a little, slowly, so the mix never sounds frozen.
        </span>
        <span aria-hidden="true" className="panel-state">
          {on ? "On" : "Off"}
        </span>
      </button>
      <div data-room="sheet" className="sheet-rows">
        {PARTS.map((part) => (
          <Bar key={part} bind={bind(part)} />
        ))}
        {/* Its place is kept, so nothing moves when it comes and goes. */}
        <div data-row="" className="sheet-part drift-end">
          {changed && (
            <button
              type="button"
              onClick={onOriginal}
              className="panel-word panel-word-start panel-arrive"
            >
              Back to the original drift
            </button>
          )}
        </div>
      </div>
    </Panel>
  );
}
