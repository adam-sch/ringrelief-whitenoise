import { INSET_PX } from "./dial-view";
import { RangeInput } from "./RangeInput";
import { SCALES, snapToScale } from "./scales";
import { Strand } from "./Strand";
import { useDrag } from "./use-drag";

/**
 * A level on the home screen: a name, a quiet number and a slack thread with a bead. A tap
 * opens it without changing it; a drag anywhere on it opens it and sets it in one movement.
 *
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label for screen readers, e.g. "Brown noise level"
 * @param {string} props.name shown
 * @param {string} [props.detail] shown quietly beside the name
 * @param {number} props.value percent
 * @param {number} [props.max] percent
 * @param {string} [props.className]
 * @param {boolean} [props.steady] doesn't move with the drift
 * @param {boolean} [props.opened] it is the one that is open, or was the last to be
 * @param {() => void} props.onOpen
 * @param {() => void} props.onGiveUp the drag that opened it was none
 * @param {(dragging: "thread" | null) => void} props.onDragging
 * @param {(value: number) => void} props.onChange
 * @param {(from: number, to: number) => void} props.onChanged after a drag
 * @param {(value: number) => void} props.onStep a change by key, in one step
 */
export function Thread({
  id,
  label,
  name,
  detail,
  value,
  max = SCALES.level.max,
  className = "",
  steady = false,
  opened = false,
  onOpen,
  onGiveUp,
  onDragging,
  onChange,
  onChanged,
  onStep,
}) {
  const text = SCALES.level.text(value);
  const drag = useDrag({
    target: id,
    value,
    min: SCALES.level.min,
    max,
    pxPerUnit: (element) => (element.clientWidth - 2 * INSET_PX) / SCALES.level.max,
    snap: (next, from) => snapToScale(SCALES.level, next, from),
    onStart: () => {
      onOpen();
      onDragging("thread");
    },
    onMove: onChange,
    onEnd: (from, to) => {
      onDragging(null);
      if (from === null)
        onGiveUp(); // it was a scroll after all
      else onChanged(from, to);
    },
  });

  return (
    // The range input inside is what the keyboard and screen readers use.
    <div
      className={`thread ${className}`}
      data-thread={id}
      data-opened={opened ? "" : undefined}
      onClick={onOpen}
      onKeyDown={(event) => event.key === "Enter" && onOpen()}
      {...drag}
    >
      <RangeInput
        label={label}
        scale={SCALES.level}
        max={max}
        value={value}
        text={text}
        onChange={onStep}
      />
      <span className="thread-words">
        <span className="thread-name">{name}</span>
        {detail && <span className="thread-detail">{detail}</span>}
        <span aria-hidden="true" className="thread-value">
          {text}
        </span>
      </span>
      <Strand
        id={steady ? undefined : id}
        level={value / SCALES.level.max}
        limit={max / SCALES.level.max}
      />
    </div>
  );
}
