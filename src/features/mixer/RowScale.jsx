import { useLayoutEffect, useRef } from "react";
import { isEarly, openRow } from "./row-room";
import { useScaleView } from "./use-scale-view";
import { useValueDrag, useWheelSteps } from "./use-value-drag";

const ROW = "[data-row]";

/** @param {HTMLElement} element @returns {HTMLElement} */
const rowOf = (element) => element.closest(ROW);

/**
 * The fine scale inside the row of its bar, which grows taller for it: downward, or upward if
 * there is room only above. It exists while the bar is in hand and a moment longer.
 *
 * @param {object} props
 * @param {import("./use-value-drag").Binding & { look: import("./Dial").Look }} props.bind
 */
export function RowScale({ bind }) {
  const scaleRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const { held, isHeld, dragging, look } = bind;
  const drag = useValueDrag("tape", bind, () => isEarly(rowOf(scaleRef.current)));
  const handleWheel = useWheelSteps(bind);

  // Before the scale is drawn, which lies the other way round in a row that opens upward.
  useLayoutEffect(() => (isHeld ? openRow(rowOf(scaleRef.current)) : undefined), [isHeld]);
  useScaleView({
    scaleRef,
    within: ROW,
    way: "row",
    held,
    dragging,
    themeId: look.themeId,
    needleRef: look.needleRef,
    live: isHeld,
  });

  return (
    <div ref={scaleRef} className="face" data-place={isHeld ? "scale" : undefined}>
      <div aria-hidden="true" className="face-plank">
        <canvas data-part="scale" />
        <i data-part="needle" className="face-needle" />
      </div>
      <div className="face-grip" onWheel={handleWheel} {...drag} />
    </div>
  );
}
