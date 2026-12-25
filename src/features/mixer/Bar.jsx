import { useRef } from "react";
import { RangeInput } from "./RangeInput";
import { isEarly } from "./row-room";
import { RowScale } from "./RowScale";
import { useLinger } from "./use-linger";
import { useValueDrag } from "./use-value-drag";

/** A little longer than a bar takes to close (`--duration-room`), ms. */
const CLOSE_MS = 700;

/**
 * One value: its name, its number, and a flat bar as wide as the screen. A tap takes it in
 * hand without changing it; a drag anywhere on it takes it and sets it in one movement, by
 * the distance dragged.
 *
 * In a theme whose scale is in the row, the bar opens into it while it is in hand.
 *
 * @param {object} props
 * @param {import("./use-value-drag").Binding & { look: import("./Dial").Look }} props.bind
 * @param {string} [props.drift] the sound whose drift it shows
 * @param {string} [props.describedBy] the id of a hint about it
 */
export function Bar({ bind, drift, describedBy }) {
  const { held, isHeld, look, onTake, onStep } = bind;
  const { key, name, label, scale, max, value, category } = held;
  const rowRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const drag = useValueDrag("bar", bind, () => isEarly(rowRef.current));
  const opens = look.way === "row";
  const isOpen = useLinger(opens && isHeld, CLOSE_MS);

  const along = (at) => (at - scale.min) / (scale.max - scale.min);
  const origin = scale.rest === undefined ? null : along(scale.rest);
  const tip = along(value);
  const text = scale.text(value);

  return (
    <div
      ref={rowRef}
      className="thread"
      data-row=""
      data-bar={key}
      data-held={isHeld ? "" : undefined}
      data-open={opens && isHeld ? "" : undefined}
      data-moving={isHeld && bind.dragging ? "" : undefined}
      style={{
        "--at": tip,
        "--from": origin === null ? undefined : Math.min(origin, tip),
        "--to": Math.max(origin ?? 0, tip),
        "--limit": max < scale.max ? along(max) : undefined,
        "--dye": category ? `var(--dye-${category}, var(--bar))` : "var(--bar)",
      }}
    >
      {isOpen && <RowScale bind={bind} />}
      {/* The range input inside is what the keyboard and screen readers use. */}
      <div
        className="bar"
        onClick={onTake}
        onKeyDown={(event) => event.key === "Enter" && bind.onSettle()}
        {...drag}
      >
        <RangeInput
          label={label}
          describedBy={describedBy}
          scale={scale}
          max={max}
          value={value}
          onChange={onStep}
        />
        <span className="bar-words">
          <span className="bar-name">{name}</span>
          <span aria-hidden="true" className="bar-number">
            <span className="bar-value">{text}</span>
            {isOpen && <span data-part="number" data-place="number" className="bar-big" />}
          </span>
        </span>
        <span aria-hidden="true" className="bar-track">
          <i className="bar-rest" />
          <i
            className="bar-fill"
            data-sided={origin === null ? undefined : ""}
            data-fill={isHeld ? "" : undefined}
            data-drift={drift}
          />
          {max < scale.max && <i className="bar-limit" />}
          <i className="bar-knob" data-knob={isHeld ? "" : undefined} />
        </span>
      </div>
    </div>
  );
}
