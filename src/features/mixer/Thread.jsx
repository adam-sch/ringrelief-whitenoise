import { INSET_PX } from "./dial-view";
import { RangeInput } from "./RangeInput";
import { SCALES, snapToScale } from "./scales";
import { useDrag } from "./use-drag";

/**
 * A level as a thread across the whole screen, as long and as thick as it is loud. A tap
 * takes it in hand without changing it; a drag anywhere on it takes it in hand and sets it.
 *
 * @param {object} props
 * @param {string} props.label for screen readers, e.g. "Brown noise level"
 * @param {string} props.name shown
 * @param {number} props.value percent
 * @param {number} [props.max] percent
 * @param {string} [props.text] shown instead of the percentage
 * @param {boolean} props.held
 * @param {string} [props.className]
 * @param {() => void} props.onHold
 * @param {(dragging: "thread" | null) => void} props.onDragging
 * @param {(value: number) => void} props.onChange
 * @param {(from: number, to: number) => void} props.onChanged after a drag
 * @param {(value: number) => void} props.onStep a change by key, in one step
 * @param {import("react").ReactNode} [props.children] beside the name
 */
export function Thread({
  label,
  name,
  value,
  max = SCALES.level.max,
  text = SCALES.level.text(value),
  held,
  className = "",
  onHold,
  onDragging,
  onChange,
  onChanged,
  onStep,
  children,
}) {
  const drag = useDrag({
    value,
    min: SCALES.level.min,
    max,
    pxPerUnit: (element) => (element.clientWidth - 2 * INSET_PX) / SCALES.level.max,
    snap: (next, from) => snapToScale(SCALES.level, next, from),
    onStart: () => {
      onHold();
      onDragging("thread");
    },
    onMove: onChange,
    onEnd: (from, to) => {
      onDragging(null);
      if (from !== null) onChanged(from, to);
    },
  });

  return (
    // The range input inside is what the keyboard and screen readers use.
    <div
      className={`thread ${className}`}
      data-held={held ? "" : undefined}
      data-limited={max < SCALES.level.max ? "" : undefined}
      onClick={onHold}
      style={{ "--loud": value / SCALES.level.max, "--limit": max / SCALES.level.max }}
      {...drag}
    >
      <RangeInput
        label={label}
        scale={SCALES.level}
        max={max}
        value={value}
        text={text}
        onChange={(next) => {
          onHold();
          onStep(next);
        }}
        onFocus={onHold}
      />
      <div className="thread-words">
        <span className="thread-name">{name}</span>
        {children}
        <span aria-hidden="true" className="thread-value">
          {text}
        </span>
      </div>
      <div aria-hidden="true" className="strand">
        <div className="strand-line" />
        <div className="strand-fill" />
      </div>
    </div>
  );
}
