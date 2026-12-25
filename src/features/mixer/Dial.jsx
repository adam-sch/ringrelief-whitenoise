import { useRef } from "react";
import { MASTER } from "./facets";
import { RangeInput } from "./RangeInput";
import { useScaleView } from "./use-scale-view";
import { useValueDrag, useWheelSteps } from "./use-value-drag";

/** Longer names than this are written smaller, so that two lines are enough. */
const LONG_TITLE = 28;

/**
 * How the theme wants the scale, and what a scale needs to go along with it.
 *
 * @typedef {object} Look
 * @property {import("./scale-view").Way} way
 * @property {string} themeId
 * @property {import("./use-scale-view").NeedleRef} needleRef
 */

/**
 * The part of the foot that belongs to the bar in hand: whose it is, what can be done with it,
 * and, unless the scale opens in the bar's own row, the big number and the fine scale.
 *
 * The slider for the keyboard is here in every theme, so that the order of the controls is
 * the same. It moves by the smallest step.
 *
 * @param {object} props
 * @param {(import("./use-value-drag").Binding & { look: Look }) | null} props.bind null while
 *   nothing is in hand. Where bars open in their rows, one that has closed again stays here,
 *   with the way back, until another is taken
 * @param {Look} props.look
 * @param {import("./use-history").Steps} [props.steps]
 * @param {() => void} [props.onUndo]
 * @param {() => void} [props.onRedo]
 * @param {(value: number) => void} [props.onReset] back to where the value has no effect
 * @param {() => void} [props.onDetail]
 * @param {(() => void) | null} [props.onTurnOn] given for a sound that is off
 */
export function Dial({ bind, look, ...actions }) {
  if (bind === null) return <div className="dial" data-way={look.way} />;
  return <InHand bind={bind} look={look} {...actions} />;
}

function InHand({ bind, look, steps, onUndo, onRedo, onReset, onDetail, onTurnOn }) {
  const { held, isHeld, onStep } = bind;
  const { title, part, label, scale, max, value, on } = held;
  const isMaster = held.key.startsWith(`${MASTER}:`);
  const isClosed = look.way === "row" && !isHeld;
  const past = steps?.past.at(-1);
  const future = steps?.future.at(-1);
  const hasSteps = past !== undefined || future !== undefined || scale.restName !== undefined;
  const slider = (
    <RangeInput
      label={`${label}, fine`}
      scale={scale}
      max={max}
      value={value}
      fine
      onChange={onStep}
    />
  );
  return (
    <section
      aria-label="In hand"
      className="dial"
      data-way={look.way}
      data-off={on ? undefined : ""}
      data-closed={isClosed ? "" : undefined}
      // Then its name is on the bar that has opened right below.
      data-master={isMaster && !isClosed ? "" : undefined}
      style={{
        "--dye": held.category ? `var(--dye-${held.category}, var(--bar))` : "var(--bar)",
      }}
    >
      <h2 className="dial-name" data-fades="">
        {/* As wide as the words, for the pictures, which keep quiet behind them. */}
        <span
          className="dial-words"
          data-place="actions"
          data-long={title.length > LONG_TITLE ? "" : undefined}
        >
          <span className="dial-of">{part ? title.slice(0, -part.length - 1) : title}</span>
          {part && <> </>}
          {part && <span className="dial-part">{part}</span>}
        </span>
      </h2>
      {/* Every word has a place of its own, whether it is there or not. So a second tap never
          hits another one. */}
      <div className="dial-actions" data-place="actions" data-fades="">
        {onDetail && (
          <button type="button" aria-haspopup="dialog" onClick={onDetail}>
            Detail
          </button>
        )}
        {scale.restName !== undefined && (
          <Action
            word={scale.restName}
            onClick={on && value !== scale.rest ? () => onReset(scale.rest) : undefined}
          />
        )}
        {onTurnOn && (
          <button type="button" onClick={onTurnOn} aria-label={`Undo, turn on ${title}`}>
            Undo
          </button>
        )}
        {on && hasSteps && (
          <>
            <Action
              word="Undo"
              label={past === undefined ? "" : `Undo to ${scale.text(past)}`}
              onClick={past === undefined ? undefined : onUndo}
            />
            <Action
              word="Redo"
              label={future === undefined ? "" : `Redo to ${scale.text(future)}`}
              onClick={future === undefined ? undefined : onRedo}
            />
          </>
        )}
      </div>
      {look.way === "row" ? (
        slider
      ) : (
        <FootScale bind={bind} look={look} fixed={isMaster}>
          {slider}
        </FootScale>
      )}
    </section>
  );
}

/**
 * One of the words at the foot. Without `onClick` only its place is there.
 *
 * @param {{ word: string, label?: string, onClick?: () => void }} props
 */
function Action({ word, label, onClick }) {
  if (!onClick) return <span aria-hidden="true" className="dial-place" data-word={word} />;
  return (
    <button type="button" onClick={onClick} aria-label={label}>
      {word}
    </button>
  );
}

/**
 * The big number and the fine scale at the foot. The number is for the eye: the slider says
 * the same.
 */
function FootScale({ bind, look, fixed, children }) {
  const scaleRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const drag = useValueDrag("tape", bind);
  const handleWheel = useWheelSteps(bind);
  useScaleView({
    scaleRef,
    within: ".dial",
    way: look.way,
    held: bind.held,
    dragging: bind.dragging,
    fixed,
    themeId: look.themeId,
    needleRef: look.needleRef,
  });
  return (
    <>
      <output
        aria-live="off"
        className="dial-number"
        data-part="number"
        data-place="number"
        data-fades=""
      />
      <div ref={scaleRef} className="tape" data-place="scale" onWheel={handleWheel} {...drag}>
        {children}
        <canvas aria-hidden="true" data-part="scale" data-fades="" />
        <i aria-hidden="true" data-part="needle" className="tape-needle" />
      </div>
    </>
  );
}
