import { useId } from "react";
import { FILTER_WIDTHS } from "@/lib/audio/constants";
import { FREQUENCY_RANGE } from "../mixer-state";

const FILTERS = [
  { value: "none", label: "Off" },
  {
    value: "bandpass",
    label: "Band-pass",
    hint: "Keeps only the sound around the filter frequency.",
  },
  { value: "notch", label: "Notch", hint: "Removes the sound around the filter frequency." },
];

const WIDTHS = [
  { value: "narrow", label: "Narrow" },
  { value: "medium", label: "Medium" },
  { value: "wide", label: "Wide" },
];

/**
 * Chooses how a sound without a pitch of its own (noise, recordings) is tuned to a
 * frequency, with a drawing of what the filter lets through.
 *
 * @param {object} props
 * @param {import("@/lib/audio/sources/types").FilterType} props.filter
 * @param {import("@/lib/audio/sources/types").FilterWidth} props.width
 * @param {number} props.frequency Hz
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onFilterChange
 * @param {(width: import("@/lib/audio/sources/types").FilterWidth) => void} props.onWidthChange
 */
export function FilterChoice({ filter, width, frequency, onFilterChange, onWidthChange }) {
  const hintId = useId();
  const hint = FILTERS.find((option) => option.value === filter)?.hint;
  return (
    <>
      <Choice
        legend="Filter"
        options={FILTERS}
        value={filter}
        onChange={onFilterChange}
        describedBy={hint ? hintId : undefined}
      />
      {hint && (
        <div className="panel-arrive">
          <p id={hintId} className="panel-note">
            {hint}
          </p>
          <FilterCurve filter={filter} width={width} frequency={frequency} />
          <Choice legend="Width" options={WIDTHS} value={width} onChange={onWidthChange} />
        </div>
      )}
    </>
  );
}

/**
 * Radios shown as a line of words; the native inputs stay for keyboard use.
 *
 * @param {{ legend: string, options: { value: string, label: string }[], value: string,
 *   onChange: (value: string) => void, describedBy?: string }} props
 */
function Choice({ legend, options, value, onChange, describedBy }) {
  const name = useId();
  return (
    <fieldset aria-describedby={describedBy} className="choice">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className="panel-word">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

const CURVE = { width: 400, height: 44, steps: 100 };

/**
 * How much gets through at each pitch, low to high, for the filter as it is set: the
 * response of a second-order band-pass or notch filter.
 */
function FilterCurve({ filter, width, frequency }) {
  const { min, max } = FREQUENCY_RANGE;
  const q = FILTER_WIDTHS[width];
  const points = Array.from({ length: CURVE.steps + 1 }, (_, i) => {
    const ratio = (min * (max / min) ** (i / CURVE.steps)) / frequency;
    const detuning = q * (ratio - 1 / ratio);
    const passed = 1 / Math.sqrt(1 + detuning ** 2);
    const gain = filter === "notch" ? Math.sqrt(1 - passed ** 2) : passed;
    const x = (i / CURVE.steps) * CURVE.width;
    return `${x.toFixed(1)},${(CURVE.height - 2 - gain * (CURVE.height - 4)).toFixed(1)}`;
  });
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${CURVE.width} ${CURVE.height}`}
      preserveAspectRatio="none"
      className="filter-curve"
    >
      <polyline points={points.join(" ")} />
    </svg>
  );
}
