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

/**
 * Chooses how a sound without a pitch of its own (noise, recordings) is tuned to a frequency.
 *
 * @param {object} props
 * @param {import("@/lib/audio/sources/types").FilterType} props.value
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onChange
 */
export function FilterControl({ value, onChange }) {
  const name = useId();
  const hintId = useId();
  const hint = OPTIONS.find((option) => option.value === value)?.hint;

  return (
    <fieldset aria-describedby={hint ? hintId : undefined}>
      <legend className="float-left w-32">Filter</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1 pl-3">
        {OPTIONS.map((option) => (
          <label key={option.value} className="flex items-center gap-1.5">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="clear-left pt-1 pl-35 text-sm opacity-75">
          {hint}
        </p>
      )}
    </fieldset>
  );
}
