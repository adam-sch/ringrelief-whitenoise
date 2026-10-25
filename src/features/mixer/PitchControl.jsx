import { useId } from "react";
import { clamp } from "@/lib/audio/params";
import { frequencyToPosition, positionToFrequency, shiftByCents } from "@/lib/audio/pitch";

/** Slider resolution: over seven octaves, one step is about 8 cents. */
const SLIDER_STEPS = 10_000;

/** Fine-tune step: a tenth of a semitone, small enough to home in on a match. */
const FINE_TUNE_CENTS = 10;

/**
 * Coarse log-scale slider, fine-tune buttons, and an exact Hz field.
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
      <div className="flex items-center gap-3">
        <label htmlFor={sliderId} className="w-32 shrink-0">
          {label}
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={SLIDER_STEPS}
          step={1}
          value={Math.round(frequencyToPosition(frequency, min, max) * SLIDER_STEPS)}
          aria-valuetext={`${rounded} Hz`}
          onChange={(event) =>
            onChange(positionToFrequency(event.target.valueAsNumber / SLIDER_STEPS, min, max))
          }
          className="min-w-0 flex-1"
        />
      </div>

      <div className="flex items-center gap-2 pl-35">
        <button
          type="button"
          aria-label={`Lower pitch by ${FINE_TUNE_CENTS} cents`}
          onClick={() => onChange(shiftByCents(frequency, -FINE_TUNE_CENTS))}
          className="rounded border px-3 py-1"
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
          className="w-24 rounded border px-2 py-1 tabular-nums"
        />
        <span>Hz</span>
        <button
          type="button"
          aria-label={`Raise pitch by ${FINE_TUNE_CENTS} cents`}
          onClick={() => onChange(shiftByCents(frequency, FINE_TUNE_CENTS))}
          className="rounded border px-3 py-1"
        >
          +
        </button>
      </div>
    </div>
  );
}
