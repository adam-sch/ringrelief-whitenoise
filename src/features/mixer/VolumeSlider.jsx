import { useId } from "react";

/**
 * @param {{ label: string, value: number, onChange: (volume: number) => void }} props
 *   value is 0–1; shown as a percentage
 */
export function VolumeSlider({ label, value, onChange }) {
  const id = useId();
  const percent = Math.round(value * 100);

  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-32 shrink-0">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={percent}
        aria-valuetext={`${percent}%`}
        onChange={(event) => onChange(event.target.valueAsNumber / 100)}
        className="min-w-0 flex-1"
      />
      <output htmlFor={id} className="w-12 text-right tabular-nums">
        {percent}%
      </output>
    </div>
  );
}
