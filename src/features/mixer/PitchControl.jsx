import { useId } from "react";
import { clamp } from "@/lib/audio/params";
import { frequencyToPosition, positionToFrequency, shiftByCents } from "@/lib/audio/pitch";
import { ControlRow, nudgeButtonClass } from "./ControlRow";
import { Slider } from "./Slider";

/** Cents in an octave; the slider works in cents, so its scale is even to the ear. */
const CENTS_PER_OCTAVE = 1200;

/** Fine-tune step: a tenth of a semitone, small enough to home in on a match. */
const FINE_TUNE_CENTS = 10;

/**
 * Log-scale slider (5 cents a step, 1 cent when dragged finely), fine-tune buttons, and
 * an exact Hz field.
 *
 * @param {object} props
 * @param {string} [props.label] visible label for the slider
 * @param {number} props.frequency Hz
 * @param {number} props.min
 * @param {number} props.max
 * @param {(hz: number) => void} props.onChange
 */
export function PitchControl({ label = "Pitch", frequency, min, max, onChange }) {
  const sliderId = useId();
  const inputId = useId();
  const rounded = Math.round(frequency);
  const range = CENTS_PER_OCTAVE * Math.log2(max / min);

  /** @param {HTMLInputElement} input */
  function commitTypedFrequency(input) {
    const typed = input.valueAsNumber;
    const next = Number.isFinite(typed) ? clamp(typed, min, max) : frequency;
    onChange(next);
    // The field is uncontrolled while typing; show what was actually applied.
    input.value = String(Math.round(next));
  }

  return (
    <div className="flex flex-col gap-2">
      <ControlRow htmlFor={sliderId} label={label} value={`${rounded} Hz`}>
        <Slider
          id={sliderId}
          min={0}
          max={range}
          step={5}
          fineStep={1}
          tick={100}
          value={Math.round(frequencyToPosition(frequency, min, max) * range)}
          valueText={`${rounded} Hz`}
          onChange={(cents) => onChange(positionToFrequency(cents / range, min, max))}
        />
      </ControlRow>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Lower pitch by ${FINE_TUNE_CENTS} cents`}
          onClick={() => onChange(shiftByCents(frequency, -FINE_TUNE_CENTS))}
          className={nudgeButtonClass}
        >
          −
        </button>
        <label htmlFor={inputId} className="sr-only">
          Frequency in hertz
        </label>
        {/*
          Uncontrolled so typing isn't clamped keystroke by keystroke (typing "5000"
          passes through "5", below the minimum). Committed on Enter or blur. The key
          resets the field whenever the frequency changes from elsewhere.
        */}
        <input
          key={rounded}
          id={inputId}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          defaultValue={rounded}
          onBlur={(event) => commitTypedFrequency(event.target)}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitTypedFrequency(event.currentTarget);
          }}
          className="h-11 w-24 rounded-md border px-2 tabular-nums"
        />
        <span>Hz</span>
        <button
          type="button"
          aria-label={`Raise pitch by ${FINE_TUNE_CENTS} cents`}
          onClick={() => onChange(shiftByCents(frequency, FINE_TUNE_CENTS))}
          className={nudgeButtonClass}
        >
          +
        </button>
      </div>
    </div>
  );
}
