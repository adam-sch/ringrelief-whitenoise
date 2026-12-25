import { drawScale, prepareCanvas } from "./draw-scale";
import { animate, prefersStill } from "./motion";
import { chooseSide, needleLimits, within } from "./number-side";

/**
 * Shows the value in hand: the big number, and the fine scale with its needle. Plain
 * JavaScript without React, because it redraws on every frame of a drag or a glide;
 * `use-scale-view.js` tells it what to show.
 *
 * The needle always stands at the value. What the three ways differ in is where it is on the
 * screen:
 * - `middle`: in the middle of the screen;
 * - `under`: straight below the knob of the bar in hand;
 * - `row`: the same, and the scale is part of the bar. While the bar is dragged it shows the
 *   whole range, in line with the bar; once let go, its marks spread into the fine ones.
 *
 * @typedef {"middle" | "under" | "row"} Way
 */

/** The knob's middle stops this far from the screen's edges, px. Matches `--inset` in bars.css. */
export const INSET_PX = 5;
/** How tall the bar in the foot's scale is, px. Matches `--band` in dial.css. */
export const BAND_PX = 26;

/** Something else is taken: its words and marks fade in, and the needle goes there, ms. */
const TAKE_MS = 420;
/** A value that changes without a finger (undo, a loaded mix, a key) glides there, ms. */
const GLIDE_MS = 500;
/** After a fine drag the needle waits, then goes back to its place, ms. */
const BACK = { middle: [350, 600], under: [350, 700], row: [450, 700] };
/** The scale of a row: to the whole range, and back to the fine marks after a short wait, ms. */
const ZOOM_OUT_MS = 420;
const ZOOM_IN_AFTER_MS = 120;
const ZOOM_IN_MS = 760;
/** A tap opens a row from this near, over this long, ms. */
const TAP_ZOOM = 0.35;
const TAP_ZOOM_MS = 900;
/** How far from the middle a fine drag may push the needle, as a part of half the width. */
const REACH = 0.74;
/** How near the edge it may push it in a row, px. */
const ROW_BRINK_PX = 28;
/** The number fades out for this long before it changes sides, ms. Matches dial.css. */
const TURN_MS = 160;
/** The numbers on the scale, px; they grow with large text until they'd touch. */
const LABEL_PX = { middle: 17, under: 16, row: 15 };
const LABEL_MOST = 1.2;

/**
 * Writes a value with its digits big and the words around them small.
 *
 * @param {HTMLElement} element
 * @param {string} text
 */
export function writeNumber(element, text) {
  if (element.dataset.text === text) return;
  element.dataset.text = text;
  const pieces = /\d/.test(text) ? text.split(/([+−-]?[\d.]+)/).filter(Boolean) : [text];
  element.replaceChildren(
    ...pieces.map((piece) => {
      if (/\d/.test(piece) || pieces.length === 1) return piece;
      const small = document.createElement("small");
      small.textContent = piece;
      return small;
    }),
  );
  element.toggleAttribute("data-word", pieces.length === 1 && !/\d/.test(text));
}

/**
 * @param {HTMLElement} root holds the parts drawn in, each marked with `data-part`:
 *   `number`, `scale` (a canvas), `needle`, and for `under` also `actions`
 * @param {Way} way
 *
 * @typedef {object} ScalePicture
 * @property {string} key what is in hand; a new key means something else was taken
 * @property {import("./scales").Scale} scale
 * @property {number} max
 * @property {number} value
 * @property {"bar" | "tape" | null} dragging
 * @property {boolean} [on] false for a sound that is off, which has nothing to set
 * @property {boolean} [fixed] the number stays where it is (`under`)
 */
export function createScaleView(root, way) {
  /** @param {string} name */
  const part = (name) => /** @type {any} */ (root.querySelector(`[data-part="${name}"]`));
  const number = part("number");
  const canvas = part("scale");
  const needle = part("needle");
  const actions = part("actions");

  /** @type {ScalePicture | null} */
  let picture = null;
  /** The value on show: on the way to `picture.value` during a glide. */
  let shown = 0;
  /** Where the needle is, px from the left. */
  let at = 0;
  /** A row's scale: 0 for the whole range, 1 for the fine marks. */
  let zoom = 1;
  let stopMotion = () => {};
  let stopZoom = () => {};
  let later = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined);
  let zoomLater = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined);
  let turning = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined);
  /** @type {import("./number-side").Side} */
  let side = "right";
  /** The width of the number with its buttons, and the text it was measured for. */
  let wide = 0;
  let measured = "";
  const css = getComputedStyle(canvas);
  if (way === "under") root.dataset.side = side;

  const width = () => canvas.clientWidth;
  const along = (value) => {
    const { min, max } = picture.scale;
    return (value - min) / (max - min);
  };
  const travel = () => Math.max(1, width() - 2 * INSET_PX);
  const xOf = (value) => INSET_PX + along(value) * travel();
  const home = (value) => (way === "middle" ? width() / 2 : xOf(value));
  function pxPerUnit() {
    if (way !== "row") return picture.scale.px;
    const whole = travel() / (picture.scale.max - picture.scale.min);
    return whole * (picture.scale.px / whole) ** zoom;
  }

  /** @returns {import("./number-side").Room} */
  function room() {
    const text = number.dataset.text ?? "";
    // Digits are all equally wide, so only their count matters.
    const key = `${text.length} ${actions.childElementCount} ${width()}`;
    if (key !== measured) {
      measured = key;
      const range = document.createRange();
      const rects = [number, actions].map((element) => {
        range.selectNodeContents(element);
        return range.getBoundingClientRect?.() ?? { left: 0, right: 0, width: 0 };
      });
      const seen = rects.filter((rect) => rect.width > 0);
      wide =
        Math.max(0, ...seen.map(({ right }) => right)) -
        Math.min(Infinity, ...seen.map(({ left }) => left));
      if (!Number.isFinite(wide)) wide = 0;
    }
    return { width: width(), edge: parseFloat(css.getPropertyValue("--edge")) || 0, wide };
  }

  /** @param {boolean} settled @param {boolean} [atOnce] without fading */
  function mindSide(settled, atOnce = prefersStill()) {
    if (way !== "under" || picture.fixed || picture.dragging === "tape") return;
    const next = chooseSide(room(), side, at, settled);
    if (next === side) return;
    side = next;
    const turn = () => {
      root.dataset.side = side;
      delete root.dataset.turning;
    };
    clearTimeout(turning);
    if (atOnce) {
      turn();
      return;
    }
    root.dataset.turning = "";
    turning = setTimeout(turn, TURN_MS);
  }

  /** How far the needle may be pushed in a fine drag. @returns {[number, number]} */
  function limits() {
    const w = width();
    if (way === "middle") return [(w / 2) * (1 - REACH), (w / 2) * (1 + REACH)];
    if (way === "row") {
      return [Math.min(ROW_BRINK_PX, at), Math.max(w - ROW_BRINK_PX, at)];
    }
    return needleLimits(room(), picture.fixed ? null : side, at);
  }

  function rest() {
    stopMotion();
    clearTimeout(later);
  }

  function draw() {
    if (!picture) return;
    writeNumber(number, picture.on === false ? "Off" : picture.scale.text(shown));
    needle.style.transform = `translateX(${at}px)`;
    const w = width();
    const h = canvas.clientHeight;
    const context = prepareCanvas(canvas, w, h);
    if (!context) return;
    const color = (name) => css.getPropertyValue(name).trim() || "transparent";
    const textSize = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    const labelPx = LABEL_PX[way] * Math.min(LABEL_MOST, Math.max(1, textSize));
    const rising = way === "row" && root.hasAttribute("data-rising");
    drawScale(context, {
      scale: picture.scale,
      value: shown,
      max: picture.max,
      needle: at,
      px: pxPerUnit(),
      zoom,
      width: w,
      height: h,
      band: way === "row" ? h : BAND_PX,
      rising,
      font: `${way === "middle" ? 400 : 500} ${labelPx}px ${css.fontFamily}`,
      colors: {
        ink: color("--foreground"),
        ground: color("--scale-ground"),
        fill: color("--scale-fill"),
        held: color("--held"),
      },
      even:
        (Number(css.getPropertyValue("--even")) || 1) *
        (Number(css.getPropertyValue("--scale-strength")) || 1),
      glow: Number(css.getPropertyValue("--scale-glow")) || 0,
    });
  }

  /** @param {number} to @param {number} ms */
  function zoomTo(to, ms) {
    clearTimeout(zoomLater);
    stopZoom();
    const from = zoom;
    if (way !== "row" || from === to) return;
    stopZoom = animate(ms, (progress) => {
      zoom = from + (to - from) * progress;
      draw();
    });
  }

  /** Brings the value and the needle to where they belong. @param {number} ms @param {number} value */
  function glide(ms, value) {
    const fromValue = shown;
    const fromAt = at;
    stopMotion = animate(
      ms,
      (progress) => {
        shown = fromValue + (value - fromValue) * progress;
        at = fromAt + (home(value) - fromAt) * progress;
        draw();
      },
      () => mindSide(true),
    );
  }

  /** @param {HTMLElement[]} elements */
  function fadeIn(...elements) {
    if (prefersStill()) return;
    for (const element of elements) {
      element?.animate?.([{ opacity: 0 }, {}], { duration: TAKE_MS, easing: "ease" });
    }
  }

  /** @param {ScalePicture} next */
  function take(next) {
    rest();
    const isFirst = picture === null;
    const before = at;
    picture = next;
    shown = next.value;
    at = home(shown);
    measured = "";
    if (way === "row") {
      zoom = next.dragging === "bar" ? 0 : TAP_ZOOM;
      zoomTo(next.dragging === "bar" ? 0 : 1, TAP_ZOOM_MS);
      draw();
      return;
    }
    draw();
    if (isFirst) {
      mindSide(true, true);
      return;
    }
    fadeIn(...root.querySelectorAll("[data-fades]"));
    const target = at;
    if (way === "under" && !next.dragging && !prefersStill()) {
      at = before;
      stopMotion = animate(
        TAKE_MS,
        (progress) => {
          at = before + (target - before) * progress;
          draw();
        },
        () => mindSide(true),
      );
    } else mindSide(!next.dragging);
  }

  return {
    /** @param {ScalePicture} next */
    show(next) {
      if (picture?.key !== next.key) {
        take(next);
        return;
      }
      const { dragging: was, value, max, on, fixed } = picture;
      picture = next;
      if (next.dragging) {
        rest();
        if (next.dragging === "tape") {
          if (was !== "tape") zoomTo(1, 200);
          at = within(at + (next.value - shown) * next.scale.px, limits());
          shown = next.value;
        } else {
          if (was !== "bar") zoomTo(0, ZOOM_OUT_MS);
          shown = next.value;
          at = home(shown);
          mindSide(false);
        }
        draw();
      } else if (was) {
        shown = next.value; // the last step onto the scale is too small to glide
        const [wait, ms] = BACK[way];
        if (was === "bar") {
          at = home(shown);
          if (way === "row") zoomLater = setTimeout(() => zoomTo(1, ZOOM_IN_MS), ZOOM_IN_AFTER_MS);
          draw();
          mindSide(true);
        } else {
          draw();
          later = setTimeout(() => glide(ms, next.value), wait);
        }
      } else if (value !== next.value || max !== next.max) {
        rest();
        glide(GLIDE_MS, next.value);
      } else if (on !== next.on || fixed !== next.fixed) {
        measured = "";
        draw();
        mindSide(true);
      }
    },
    /** Draws it again, e.g. at another size, in other colors or once the font has loaded. */
    redraw() {
      if (!picture) return;
      measured = "";
      if (!picture.dragging) {
        rest();
        shown = picture.value;
        at = home(shown);
      }
      draw();
      if (!picture.dragging) mindSide(true);
    },
    /**
     * For a theme's picture, which may reach for the needle.
     *
     * @returns {{ x: number, from: number, to: number, fillFrom: number, fillTo: number } | null}
     *   in px of the window
     */
    needle() {
      if (!picture || picture.on === false) return null;
      const { left, right, width: w } = canvas.getBoundingClientRect();
      if (w === 0) return null;
      const { min, max, rest: neutral = min } = picture.scale;
      const x = left + at;
      const px = pxPerUnit();
      const seen = (value) => Math.min(right, Math.max(left, x + (value - shown) * px));
      const origin = seen(neutral);
      return {
        x,
        from: seen(min),
        to: seen(max),
        fillFrom: Math.min(origin, x),
        fillTo: Math.max(origin, x),
      };
    },
    destroy() {
      rest();
      stopZoom();
      clearTimeout(zoomLater);
      clearTimeout(turning);
    },
  };
}
