import { useId } from "react";

/**
 * @param {number} percent −100 (left) to 100 (right)
 * @returns {string} e.g. "Center", "20% left"
 */
export function describeBalance(percent) {
  if (percent === 0) return "Center";
  return `${Math.abs(percent)}% ${percent < 0 ? "left" : "right"}`;
}

/**
 * Left/right balance with a one-tap reset to center (sliders are hard to land
 * exactly on zero by touch).
 *
 * @param {{ label: string, value: number, onChange: (balance: number) => void }} props
 *   value is −1 (left) to 1 (right)
 */
export function BalanceSlider({ label, value, onChange }) {
  const id = useId();
  const percent = Math.round(value * 100);
  const description = describeBalance(percent);

  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-32 shrink-0">
        {label}
      </label>
      <span aria-hidden="true">L</span>
      <input
        id={id}
        type="range"
        min={-100}
        max={100}
        step={1}
        value={percent}
        aria-valuetext={description}
        onChange={(event) => onChange(event.target.valueAsNumber / 100)}
        className="min-w-0 flex-1"
      />
      <span aria-hidden="true">R</span>
      <output htmlFor={id} className="w-20 text-right tabular-nums">
        {description}
      </output>
      <button
        type="button"
        onClick={() => onChange(0)}
        disabled={percent === 0}
        aria-label={`Center ${label.toLowerCase()}`}
        className="rounded border px-2 py-1 disabled:opacity-40"
      >
        Center
      </button>
    </div>
  );
}
