import { useId } from "react";
import { MAX_SHIFT_SEMITONES } from "@/lib/audio/constants";
import { ControlRow, nudgeButtonClass } from "./ControlRow";

/**
 * @param {number} semitones
 * @returns {string} e.g. "Original", "+3 semitones", "−1 semitone"
 */
export function describeShift(semitones) {
  if (semitones === 0) return "Original";
  const sign = semitones > 0 ? "+" : "−";
  const size = Math.abs(semitones);
  return `${sign}${size} semitone${size === 1 ? "" : "s"}`;
}

/**
 * @param {number} percent −100 (darkest) to 100 (brightest)
 * @returns {string} e.g. "Neutral", "40% darker"
 */
export function describeTone(percent) {
  if (percent === 0) return "Neutral";
  return `${Math.abs(percent)}% ${percent < 0 ? "darker" : "brighter"}`;
}

/** Within this many percent of neutral, the tone slider snaps to neutral. */
const TONE_SNAP_PERCENT = 5;

/**
 * Extra shaping, folded away by default to keep the card simple: pitch shift (recordings
 * only) and a darker/brighter tone control.
 *
 * `<details>` gives the show/hide behaviour, keyboard support, and the expanded state for
 * screen readers without any React state.
 *
 * @param {object} props
 * @param {string} props.soundLabel
 * @param {number} props.tone −1 to 1
 * @param {(tone: number) => void} props.onToneChange
 * @param {number} [props.shift] semitones; omitted for sounds that can't be shifted
 * @param {(shift: number) => void} [props.onShiftChange]
 */
export function ShapeControls({ soundLabel, tone, onToneChange, shift, onShiftChange }) {
  const shiftId = useId();
  const toneId = useId();
  const tonePercent = Math.round(tone * 100);
  const changed = tonePercent !== 0 || (shift ?? 0) !== 0;

  return (
    <details className="group rounded-md border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        Shape the sound{changed && <span className="font-normal opacity-75"> (changed)</span>}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {shift !== undefined && (
          <ControlRow htmlFor={shiftId} label="Pitch shift" value={describeShift(shift)}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={`Lower ${soundLabel} by a semitone`}
                disabled={shift <= -MAX_SHIFT_SEMITONES}
                onClick={() => onShiftChange(shift - 1)}
                className={nudgeButtonClass}
              >
                −
              </button>
              <input
                id={shiftId}
                type="range"
                min={-MAX_SHIFT_SEMITONES}
                max={MAX_SHIFT_SEMITONES}
                step={1}
                value={shift}
                aria-valuetext={describeShift(shift)}
                onChange={(event) => onShiftChange(event.target.valueAsNumber)}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                aria-label={`Raise ${soundLabel} by a semitone`}
                disabled={shift >= MAX_SHIFT_SEMITONES}
                onClick={() => onShiftChange(shift + 1)}
                className={nudgeButtonClass}
              >
                +
              </button>
            </div>
            <p className="text-xs opacity-75">Higher also plays faster; lower plays slower.</p>
          </ControlRow>
        )}
        <ControlRow htmlFor={toneId} label="Tone" value={describeTone(tonePercent)}>
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-xs opacity-75">
              Darker
            </span>
            <input
              id={toneId}
              type="range"
              min={-100}
              max={100}
              step={1}
              value={tonePercent}
              aria-valuetext={describeTone(tonePercent)}
              onChange={(event) => {
                const percent = event.target.valueAsNumber;
                onToneChange(Math.abs(percent) <= TONE_SNAP_PERCENT ? 0 : percent / 100);
              }}
              className="min-w-0 flex-1"
            />
            <span aria-hidden="true" className="text-xs opacity-75">
              Brighter
            </span>
          </div>
        </ControlRow>
        {changed && (
          <button
            type="button"
            onClick={() => {
              onToneChange(0);
              if (shift !== undefined) onShiftChange(0);
            }}
            className="self-start rounded-md border px-3 py-1.5 text-sm"
          >
            Reset shape
          </button>
        )}
      </div>
    </details>
  );
}
