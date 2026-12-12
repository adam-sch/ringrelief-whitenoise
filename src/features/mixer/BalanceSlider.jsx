import { useId } from "react";
import { ControlRow, nudgeButtonClass } from "./ControlRow";

/** Within this many percent of center, the slider snaps to center. */
export const CENTER_SNAP_PERCENT = 5;

/** How far one tap of the ‹ / › buttons moves the balance, in percent. */
export const NUDGE_PERCENT = 10;

/**
 * @param {number} percent −100 (left) to 100 (right)
 * @returns {string} e.g. "Center", "20% left"
 */
export function describeBalance(percent) {
  if (percent === 0) return "Center";
  return `${Math.abs(percent)}% ${percent < 0 ? "left" : "right"}`;
}

/**
 * Slider position → balance percent, snapping to center near the middle (a finger
 * can't land exactly on zero).
 *
 * @param {number} percent
 */
export function snapToCenter(percent) {
  return Math.abs(percent) <= CENTER_SNAP_PERCENT ? 0 : percent;
}

/**
 * One nudge step: moves to the next multiple of NUDGE_PERCENT in that direction, so
 * repeated taps land on round values (20% left, 30% left...).
 *
 * @param {number} percent
 * @param {-1 | 1} direction
 */
export function nudge(percent, direction) {
  const steps =
    direction < 0
      ? Math.ceil(percent / NUDGE_PERCENT) - 1
      : Math.floor(percent / NUDGE_PERCENT) + 1;
  return Math.max(-100, Math.min(100, steps * NUDGE_PERCENT));
}

/**
 * Left/right balance. The slider snaps to center and shows a center tick; ‹ / › move
 * in 10% steps; Center resets.
 *
 * @param {{ label: string, value: number, onChange: (balance: number) => void }} props
 *   value is −1 (left) to 1 (right)
 */
export function BalanceSlider({ label, value, onChange }) {
  const id = useId();
  const ticksId = useId();
  const percent = Math.round(value * 100);
  const description = describeBalance(percent);
  const name = label.toLowerCase();

  return (
    <ControlRow htmlFor={id} label={label} value={description}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Move ${name} left`}
          disabled={percent <= -100}
          onClick={() => onChange(nudge(percent, -1) / 100)}
          className={nudgeButtonClass}
        >
          <span aria-hidden="true" className="text-xl leading-none">
            ‹
          </span>
        </button>
        <input
          id={id}
          type="range"
          min={-100}
          max={100}
          step={1}
          list={ticksId}
          value={percent}
          aria-valuetext={description}
          onChange={(event) => onChange(snapToCenter(event.target.valueAsNumber) / 100)}
          className="min-w-0 flex-1"
        />
        {/* Draws a tick at center on the slider track. */}
        <datalist id={ticksId}>
          <option value={0} />
        </datalist>
        <button
          type="button"
          aria-label={`Move ${name} right`}
          disabled={percent >= 100}
          onClick={() => onChange(nudge(percent, 1) / 100)}
          className={nudgeButtonClass}
        >
          <span aria-hidden="true" className="text-xl leading-none">
            ›
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChange(0)}
          disabled={percent === 0}
          aria-label={`Center ${name}`}
          className="h-9 shrink-0 rounded-md border px-2 text-sm disabled:opacity-40"
        >
          Center
        </button>
      </div>
    </ControlRow>
  );
}
