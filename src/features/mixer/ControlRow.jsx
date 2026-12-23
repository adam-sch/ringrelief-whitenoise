/**
 * Layout for one control: its label, current value and any buttons on one line, the
 * control below. Nothing sits beside a slider, so it can use the whole screen width.
 *
 * @param {object} props
 * @param {string} props.htmlFor id of the control the label names
 * @param {string} props.label
 * @param {import("react").ReactNode} props.value current value, shown as text
 * @param {import("react").ReactNode} [props.actions] small buttons after the value
 * @param {import("react").ReactNode} props.children the control
 */
export function ControlRow({ htmlFor, label, value, actions, children }) {
  return (
    <div className="flex flex-col">
      <div className="flex min-h-11 items-center gap-2 text-sm">
        <label htmlFor={htmlFor} className="font-medium">
          {label}
        </label>
        <output htmlFor={htmlFor} className="ml-auto text-right text-base tabular-nums">
          {value}
        </output>
        {actions}
      </div>
      {children}
    </div>
  );
}

/** Class names for the small square buttons beside a control's value. */
export const nudgeButtonClass =
  "flex size-11 shrink-0 items-center justify-center rounded-md border text-lg disabled:opacity-40";
