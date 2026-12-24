import { useId } from "react";
import { clamp } from "@/lib/audio/params";
import { shiftByCents } from "@/lib/audio/pitch";
import { FREQUENCY_RANGE } from "../mixer-state";

/** Fine-tune step: a tenth of a semitone, small enough to home in on a match. */
const FINE_TUNE_CENTS = 10;

/**
 * A frequency typed in hertz, with a small step down and up beside it.
 *
 * @param {{ frequency: number, onChange: (hz: number) => void }} props
 */
export function ExactFrequency({ frequency, onChange }) {
  const inputId = useId();
  const { min, max } = FREQUENCY_RANGE;
  const rounded = Math.round(frequency);

  /** @param {number} cents */
  function shift(cents) {
    const next = clamp(shiftByCents(frequency, cents), min, max);
    if (next !== frequency) onChange(next);
  }

  /** @param {HTMLInputElement} input */
  function commit(input) {
    const typed = input.valueAsNumber;
    const next = Number.isFinite(typed) ? clamp(typed, min, max) : frequency;
    // Leaving the field as it was must not round away a finer setting.
    if (next !== rounded) onChange(next);
    // The field is uncontrolled while typing; show what was actually applied.
    input.value = String(Math.round(next));
  }

  return (
    <div className="exact">
      <label htmlFor={inputId}>Exactly</label>
      <button
        type="button"
        aria-label={`Lower pitch by ${FINE_TUNE_CENTS} cents`}
        onClick={() => shift(-FINE_TUNE_CENTS)}
        className="panel-word"
      >
        −
      </button>
      {/*
        Uncontrolled so typing isn't clamped keystroke by keystroke (typing "5000" passes
        through "5", below the minimum). Committed on Enter or blur. The key resets the
        field whenever the frequency changes from elsewhere.
      */}
      <input
        key={rounded}
        id={inputId}
        type="number"
        inputMode="numeric"
        aria-label="Frequency in hertz"
        min={min}
        max={max}
        step={1}
        defaultValue={rounded}
        onBlur={(event) => commit(event.target)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit(event.currentTarget);
        }}
        className="panel-field"
      />
      <span>Hz</span>
      <button
        type="button"
        aria-label={`Raise pitch by ${FINE_TUNE_CENTS} cents`}
        onClick={() => shift(FINE_TUNE_CENTS)}
        className="panel-word"
      >
        +
      </button>
    </div>
  );
}
