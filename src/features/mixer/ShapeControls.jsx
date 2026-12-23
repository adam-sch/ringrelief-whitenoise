import { useId } from "react";
import { MAX_SHIFT_SEMITONES } from "@/lib/audio/constants";
import { ControlRow, nudgeButtonClass } from "./ControlRow";
import { Slider } from "./Slider";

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
    <details className="border-t pt-1">
      <summary className="flex min-h-11 cursor-pointer items-center gap-1 text-sm font-medium">
        Shape the sound{changed && <span className="font-normal opacity-75"> (changed)</span>}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {shift !== undefined && (
          <ControlRow
            htmlFor={shiftId}
            label="Pitch shift"
            value={describeShift(shift)}
            actions={
              <>
                <button
                  type="button"
                  aria-label={`Lower ${soundLabel} by a semitone`}
                  disabled={shift <= -MAX_SHIFT_SEMITONES}
                  onClick={() => onShiftChange(shift - 1)}
                  className={nudgeButtonClass}
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label={`Raise ${soundLabel} by a semitone`}
                  disabled={shift >= MAX_SHIFT_SEMITONES}
                  onClick={() => onShiftChange(shift + 1)}
                  className={nudgeButtonClass}
                >
                  +
                </button>
              </>
            }
          >
            <Slider
              id={shiftId}
              min={-MAX_SHIFT_SEMITONES}
              max={MAX_SHIFT_SEMITONES}
              step={1}
              tick={1}
              origin={0}
              value={shift}
              valueText={describeShift(shift)}
              onChange={onShiftChange}
            />
            <p className="text-xs text-muted">Higher also plays faster; lower plays slower.</p>
          </ControlRow>
        )}
        <ControlRow htmlFor={toneId} label="Tone" value={describeTone(tonePercent)}>
          <Slider
            id={toneId}
            min={-100}
            max={100}
            step={1}
            tick={1}
            origin={0}
            snap={(percent) => (Math.abs(percent) <= TONE_SNAP_PERCENT ? 0 : percent)}
            value={tonePercent}
            valueText={describeTone(tonePercent)}
            onChange={(percent) => onToneChange(percent / 100)}
          />
          <div aria-hidden="true" className="flex justify-between text-xs text-muted">
            <span>Darker</span>
            <span>Brighter</span>
          </div>
        </ControlRow>
        {changed && (
          <button
            type="button"
            onClick={() => {
              onToneChange(0);
              if (shift !== undefined) onShiftChange(0);
            }}
            className="min-h-11 self-start rounded-md border px-3 text-sm"
          >
            Reset shape
          </button>
        )}
      </div>
    </details>
  );
}
