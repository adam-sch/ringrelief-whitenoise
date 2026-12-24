import { clamp } from "@/lib/audio/params";

/**
 * The control underneath a thread or a scale for the keyboard and screen readers: a native
 * range input that can't be seen and takes no part in pointer input, because native
 * sliders jump to wherever they are touched.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {import("./scales").Scale} props.scale
 * @param {number} [props.max] default: the scale's end
 * @param {number} props.value
 * @param {string} [props.text] default: the value in the scale's words
 * @param {boolean} [props.fine] arrow keys move by the smallest step without Shift too
 * @param {(value: number) => void} props.onChange
 * @param {() => void} [props.onFocus] keyboard focus only
 */
export function RangeInput({
  label,
  scale,
  max = scale.max,
  value,
  text = scale.text(value),
  fine = false,
  onChange,
  onFocus,
}) {
  /** @param {import("react").KeyboardEvent<HTMLInputElement>} event */
  function handleKeyDown(event) {
    const direction = {
      ArrowLeft: -1,
      ArrowDown: -1,
      PageDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageUp: 1,
    }[event.key];
    if (!direction) return;
    event.preventDefault();
    let by = fine || event.shiftKey ? scale.step : scale.key;
    if (event.key.startsWith("Page")) by = fine ? scale.key : scale.page;
    const next = Number(
      (Math.round((value + direction * by) / scale.step) * scale.step).toFixed(6),
    );
    onChange(clamp(next, scale.min, max));
  }

  return (
    <input
      type="range"
      className="range"
      aria-label={label}
      aria-valuetext={text}
      min={scale.min}
      max={max}
      step="any"
      value={value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
      onKeyDown={handleKeyDown}
      onFocus={(event) => event.target.matches(":focus-visible") && onFocus?.()}
    />
  );
}
