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
    <fieldset aria-describedby={hint ? hintId : undefined} className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">Filter</legend>
      {/* Radios styled as a segmented control; the native inputs stay for keyboard use. */}
      <div className="flex w-fit overflow-hidden rounded-md border">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center px-3 py-1.5 text-sm not-first:border-l has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2"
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
      {hint && (
        <p id={hintId} className="text-sm opacity-75">
          {hint}
        </p>
      )}
    </fieldset>
  );
}
