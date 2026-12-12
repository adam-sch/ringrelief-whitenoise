import { useId } from "react";
import { ControlRow } from "./ControlRow";

/**
 * @param {{ label: string, value: number, onChange: (volume: number) => void }} props
 *   value is 0–1; shown as a percentage
 */
export function VolumeSlider({ label, value, onChange }) {
  const id = useId();
  const percent = Math.round(value * 100);

  return (
    <ControlRow htmlFor={id} label={label} value={`${percent}%`}>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={percent}
        aria-valuetext={`${percent}%`}
        onChange={(event) => onChange(event.target.valueAsNumber / 100)}
      />
    </ControlRow>
  );
}
