import { useEffect, useLayoutEffect, useRef } from "react";
import { createScaleView } from "./scale-view";

/** @typedef {{ current: (() => object | null) | null }} NeedleRef */

/**
 * Connects a scale's elements with `scale-view.js`. The layout effect hands it every new
 * value before the browser paints, so the picture never lags behind the finger.
 *
 * @param {object} options
 * @param {import("react").RefObject<HTMLElement | null>} options.scaleRef the scale, which
 *   holds the canvas
 * @param {string} options.within selects the element around it that has the number as well;
 *   not a ref, because React sets a parent's ref only after its children's layout effects
 * @param {import("./scale-view").Way} options.way
 * @param {import("./facets").HeldValue} options.held
 * @param {"bar" | "tape" | null} options.dragging
 * @param {boolean} [options.fixed] see `ScalePicture`
 * @param {string} options.themeId the canvas is drawn again in another theme's colors
 * @param {NeedleRef} options.needleRef where a theme's picture asks for the needle
 * @param {boolean} [options.live] false for a scale that is on its way out
 */
export function useScaleView({
  scaleRef,
  within,
  way,
  held,
  dragging,
  fixed,
  themeId,
  needleRef,
  live = true,
}) {
  const { key, scale, max, value, on } = held;
  const viewRef = useRef(/** @type {ReturnType<typeof createScaleView> | null} */ (null));

  useLayoutEffect(() => {
    const view = createScaleView(scaleRef.current.closest(within), way);
    viewRef.current = view;
    return () => view.destroy();
  }, [scaleRef, within, way]);

  useLayoutEffect(() => {
    if (!live) return;
    const needle = () => viewRef.current.needle();
    needleRef.current = needle;
    return () => {
      if (needleRef.current === needle) needleRef.current = null;
    };
  }, [live, needleRef]);

  // After the one above, so a new view gets its picture in the same moment.
  useLayoutEffect(() => {
    viewRef.current.show({ key, scale, max, value, dragging, on, fixed });
  }, [way, key, scale, max, value, dragging, on, fixed]);

  useLayoutEffect(() => {
    viewRef.current.redraw();
  }, [themeId]);

  useEffect(() => {
    const redraw = () => viewRef.current?.redraw();
    document.fonts?.ready.then(redraw);
    // A theme's picture has arrived or has gone: the scale may let it show through.
    const scene = new MutationObserver(redraw);
    scene.observe(document.documentElement, { attributeFilter: ["data-scene"] });
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(redraw);
    const canvas = scaleRef.current.querySelector("canvas");
    size?.observe(canvas);
    // The browser may take the picture away, and gives back an empty canvas.
    canvas.addEventListener("contextrestored", redraw);
    const forcedColors = window.matchMedia?.("(forced-colors: active)");
    forcedColors?.addEventListener?.("change", redraw);
    return () => {
      scene.disconnect();
      size?.disconnect();
      canvas.removeEventListener("contextrestored", redraw);
      forcedColors?.removeEventListener?.("change", redraw);
    };
  }, [scaleRef, way]);
}
