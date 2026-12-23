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
 * @param {{ label: string, value: number, max?: number, onChange: (volume: number) => void }} props
 *   value and max are 0–1; shown as percentages, to a tenth when set that finely
 */
export function VolumeSlider({ label, value, max = 1, onChange }) {
  const id = useId();
  const percent = roundToStep(value * 100, 0.1);
  const maxPercent = roundToStep(max * 100, 0.1);
  const name = label.toLowerCase();

  /** @param {number} next percent */
  const setPercent = (next) => onChange(clamp(next, 0, maxPercent) / 100);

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
            disabled={percent >= maxPercent}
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
        max={maxPercent}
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
