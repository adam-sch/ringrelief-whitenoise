/**
 * Layout for one control: its label and current value on one line, the control below
 * at full width, so sliders stay long enough to use on a phone.
 *
 * @param {object} props
 * @param {string} props.htmlFor id of the control the label names
 * @param {string} props.label
 * @param {import("react").ReactNode} props.value current value, shown as text
 * @param {import("react").ReactNode} props.children the control
 */
export function ControlRow({ htmlFor, label, value, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label htmlFor={htmlFor} className="font-medium">
          {label}
        </label>
        <output htmlFor={htmlFor} className="tabular-nums opacity-80">
          {value}
        </output>
      </div>
      {children}
    </div>
  );
}

/** Class names for the small square buttons beside sliders. */
export const nudgeButtonClass =
  "flex size-9 shrink-0 items-center justify-center rounded-md border text-base disabled:opacity-40";
