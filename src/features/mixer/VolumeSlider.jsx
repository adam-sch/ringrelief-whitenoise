import { useId } from "react";
import { clamp } from "@/lib/audio/params";
import { ControlRow, nudgeButtonClass } from "./ControlRow";
import { Slider } from "./Slider";
import { roundToStep } from "./slider-drag";

/**
 * @param {number} percent
 * @returns {string} e.g. "50%", "52.4%"
 */
export function describePercent(percent) {
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

/**
 * @param {{ label: string, value: number, onChange: (volume: number) => void }} props
 *   value is 0–1; shown as a percentage, to a tenth when set that finely
 */
export function VolumeSlider({ label, value, onChange }) {
  const id = useId();
  const percent = roundToStep(value * 100, 0.1);
  const name = label.toLowerCase();

  /** @param {number} next percent */
  const setPercent = (next) => onChange(clamp(next, 0, 100) / 100);

  return (
    <ControlRow
      htmlFor={id}
      label={label}
      value={describePercent(percent)}
      actions={
        <>
          <button
            type="button"
            aria-label={`Lower ${name} by 1%`}
            disabled={percent <= 0}
            onClick={() => setPercent(roundToStep(percent - 1, 0.1))}
            className={nudgeButtonClass}
          >
            −
          </button>
          <button
            type="button"
            aria-label={`Raise ${name} by 1%`}
            disabled={percent >= 100}
            onClick={() => setPercent(roundToStep(percent + 1, 0.1))}
            className={nudgeButtonClass}
          >
            +
          </button>
        </>
      }
    >
      <Slider
        id={id}
        min={0}
        max={100}
        step={1}
        fineStep={0.1}
        tick={1}
        value={percent}
        valueText={describePercent(percent)}
        onChange={setPercent}
      />
    </ControlRow>
  );
}
