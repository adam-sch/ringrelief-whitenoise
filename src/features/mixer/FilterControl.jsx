import { useId } from "react";

const OPTIONS = [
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
 * Radios styled as a segmented control; the native inputs stay for keyboard use.
 *
 * @param {{ legend: string, options: { value: string, label: string }[], value: string,
 *   onChange: (value: string) => void, describedBy?: string }} props
 */
function Segmented({ legend, options, value, onChange, describedBy }) {
  const name = useId();
  return (
    <fieldset aria-describedby={describedBy} className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="flex w-fit overflow-hidden rounded-md border border-fill">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center px-3 text-sm not-first:border-l not-first:border-fill has-checked:bg-chip-on has-checked:text-chip-on-ink has-focus-visible:outline-2"
          >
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
      </div>
    </fieldset>
  );
}

/**
 * Chooses how a sound without a pitch of its own (noise, recordings) is tuned to a frequency.
 *
 * @param {object} props
 * @param {import("@/lib/audio/sources/types").FilterType} props.value
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onChange
 * @param {import("@/lib/audio/sources/types").FilterWidth} [props.width]
 * @param {(width: import("@/lib/audio/sources/types").FilterWidth) => void} [props.onWidthChange]
 */
export function FilterControl({ value, onChange, width, onWidthChange }) {
  const hintId = useId();
  const hint = OPTIONS.find((option) => option.value === value)?.hint;

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        legend="Filter"
        options={OPTIONS}
        value={value}
        onChange={onChange}
        describedBy={hint ? hintId : undefined}
      />
      {hint && (
        <p id={hintId} className="-mt-1 text-sm opacity-75">
          {hint}
        </p>
      )}
      {value !== "none" && width && onWidthChange && (
        <Segmented legend="Width" options={WIDTHS} value={width} onChange={onWidthChange} />
      )}
    </div>
  );
}
