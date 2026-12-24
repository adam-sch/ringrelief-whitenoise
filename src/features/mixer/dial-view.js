import { clamp } from "@/lib/audio/params";

/**
 * Draws the instrument: the big number, the knot on the rail, the fan of lines, and the
 * fine scale. Plain JavaScript without React, because it redraws on every frame of a drag
 * or a glide; `Instrument.jsx` tells it what to show.
 */

/** The knot's middle stops this far from the screen's edges, px. Matches `--inset` in loom.css. */
export const INSET_PX = 11;

/** Taking something else in hand: the knot glides over while the words cross-fade, ms. */
const TAKE_MS = 420;
/** A value that changes without a finger (undo, a loaded mix, a key) glides there, ms. */
const GLIDE_MS = 500;
/** After a fine drag the scale waits, then slides until its middle is the value again, ms. */
const CENTER_AFTER_MS = 350;
const CENTER_MS = 600;
/** How far from the middle the pin may get in a fine drag, as a part of half the width. */
const REACH = 0.74;
const FAN_LINES = 8;
const MAX_PIXEL_RATIO = 3;
/** The numbers on the fine scale, px; they grow with large text until they'd touch. */
const LABEL_PX = 17;
const LABEL_MOST = 1.2;

const prefersStill = () =>
  document.hidden || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true);

/** Slow at both ends. @param {number} t 0–1 */
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/**
 * @param {number} ms
 * @param {(progress: number) => void} onFrame eased, 0–1; always ends with 1
 * @returns {() => void} stops it where it is
 */
function animate(ms, onFrame) {
  if (prefersStill()) {
    onFrame(1);
    return () => {};
  }
  const start = performance.now();
  let request = requestAnimationFrame(function frame(now) {
    const t = clamp((now - start) / ms, 0, 1);
    onFrame(ease(t));
    if (t < 1) request = requestAnimationFrame(frame);
  });
  return () => cancelAnimationFrame(request);
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {number} width css px
 * @param {number} height css px
 * @returns {CanvasRenderingContext2D | null} cleared; null where canvas isn't supported
 */
function prepare(canvas, width, height) {
  const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext("2d");
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  context?.clearRect(0, 0, width, height);
  return context;
}

/** Fades the old picture out over the new one. @param {HTMLElement} element @param {HTMLElement} ghost */
function crossFade(element, ghost) {
  if (!element.animate) return;
  ghost.removeAttribute("data-part");
  for (const inner of ghost.querySelectorAll("[data-part]")) inner.removeAttribute("data-part");
  ghost.setAttribute("aria-hidden", "true");
  ghost.classList.add("ghost");
  element.before(ghost);
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TAKE_MS / 2, fill: "forwards" });
  setTimeout(() => ghost.remove(), TAKE_MS / 2);
  element.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], TAKE_MS);
}

/**
 * @param {HTMLElement} root holds the parts drawn in, each marked with `data-part`
 *
 * @typedef {object} DialPicture
 * @property {string} key what is in hand; a new key means something else was taken
 * @property {string} title
 * @property {import("./scales").Scale} scale
 * @property {number} max
 * @property {number} value
 * @property {"rail" | "tape" | null} dragging
 */
export function createDialView(root) {
  /** @param {string} name */
  const part = (name) => /** @type {any} */ (root.querySelector(`[data-part="${name}"]`));
  const parts = {
    title: part("title"),
    number: part("number"),
    knot: part("knot"),
    lead: part("lead"),
    fan: part("fan"),
    tape: part("tape"),
    pin: part("pin"),
  };
  /** @type {DialPicture | null} */
  let picture = null;
  /** The value on show: on the way to `picture.value` during a glide. */
  let shown = 0;
  /** The value in the middle of the fine scale. */
  let middle = 0;
  /** How far the knot still has to go after a change of hands, px. */
  let slip = 0;
  let stopMotion = () => {};
  let centerTimer = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined);
  const css = getComputedStyle(root);
  const textSize = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
  const labelPx = LABEL_PX * clamp(textSize, 1, LABEL_MOST);
  const color = (name) => css.getPropertyValue(name).trim() || "#888";

  const width = () => root.clientWidth;
  const along = (value) => {
    const { min, max } = picture.scale;
    return (value - min) / (max - min);
  };
  const xOf = (value) => INSET_PX + along(value) * (width() - 2 * INSET_PX);

  function rest() {
    stopMotion();
    clearTimeout(centerTimer);
  }

  function drawNumber() {
    const text = picture.scale.text(shown);
    if (parts.number.dataset.text === text) return;
    parts.number.dataset.text = text;
    // The digits are big, the words and units around them small.
    const pieces = /\d/.test(text) ? text.split(/([\d.]+)/).filter(Boolean) : [text];
    parts.number.replaceChildren(
      ...pieces.map((piece) => {
        if (/\d/.test(piece) || pieces.length === 1) return piece;
        const small = document.createElement("small");
        small.textContent = piece;
        return small;
      }),
    );
    parts.number.toggleAttribute("data-word", pieces.length === 1 && !/\d/.test(text));
  }

  function drawTape() {
    const { scale } = picture;
    const w = width();
    const h = parts.tape.clientHeight;
    const context = prepare(parts.tape, w, h);
    const half = w / 2;
    const xOnTape = (value) => half + (value - middle) * scale.px;
    parts.pin.style.transform = `translateX(${xOnTape(shown)}px)`;
    if (!context) return;
    const reach = (half + 60) / scale.px;
    context.textAlign = "center";
    context.font = `400 ${labelPx}px ${css.fontFamily}`;
    context.fillStyle = color("--foreground");
    for (const { at, size, label } of scale.ticks(middle - reach, middle + reach)) {
      const x = xOnTape(at);
      const away = Math.abs(x - half) / half;
      // Past the volume limit the scale goes on, but faintly: it can't be reached.
      const within = at > picture.max + 1e-6 ? 0.35 : 1;
      const strength = clamp(1.1 - away * away * 0.6, 0, 1) * within;
      context.globalAlpha = strength * [0.4, 0.65, 0.95][size];
      context.fillRect(x - 0.75, 0, 1.5, [8, 13, 19][size]);
      if (label) {
        context.globalAlpha = strength;
        context.fillText(label, x, h * 0.69);
      }
    }
    context.globalAlpha = 1;
  }

  /** From the piece of the rail that the fine scale shows, to the whole width of it. */
  function drawFan() {
    const { scale } = picture;
    const w = width();
    const h = parts.fan.clientHeight;
    const context = prepare(parts.fan, w, h);
    if (!context) return;
    const x = xOf(clamp(middle, scale.min, scale.max)) + slip;
    const piece = Math.max(6, (w / scale.px / (scale.max - scale.min)) * (w - 2 * INSET_PX));
    const gradient = context.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, color("--star"));
    gradient.addColorStop(1, color("--ember"));
    context.strokeStyle = gradient;
    context.lineWidth = 1;
    for (let i = 0; i <= FAN_LINES; i++) {
      const across = i / FAN_LINES - 0.5;
      const value = middle + (across * w) / scale.px;
      if (value < scale.min - 1e-6 || value > scale.max + 1e-6) continue; // no rail up there
      // The middle lines are the strongest, so the fan melts into the sky at its sides.
      context.globalAlpha = 0.6 - Math.abs(across) * 0.7;
      context.beginPath();
      context.moveTo(x + across * piece, 0);
      context.bezierCurveTo(
        x + across * piece,
        h * 0.45,
        w * (across + 0.5),
        h * 0.4,
        w * (across + 0.5),
        h,
      );
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function draw() {
    if (!picture) return;
    drawNumber();
    const x = xOf(shown) + slip;
    parts.knot.style.transform = `translateX(${x}px)`;
    // Balance and the like fill from their middle; a negative scale points it leftwards.
    const origin = picture.scale.rest === undefined ? 0 : xOf(picture.scale.rest);
    const length = (x - origin) / Math.max(width(), 1);
    parts.lead.style.transform = `translateX(${origin}px) scaleX(${length})`;
    drawTape();
    drawFan();
  }

  /** @param {DialPicture} next */
  function take(next) {
    rest();
    const before = picture && xOf(shown) + slip;
    const still = before === null || prefersStill();
    if (!still) {
      const words = parts.title.parentElement;
      crossFade(words, /** @type {HTMLElement} */ (words.cloneNode(true)));
      const ghost = document.createElement("canvas");
      ghost.width = parts.tape.width;
      ghost.height = parts.tape.height;
      if (ghost.width && ghost.height) ghost.getContext("2d")?.drawImage(parts.tape, 0, 0);
      crossFade(parts.tape, ghost);
    }
    picture = next;
    shown = next.value;
    middle = next.value;
    slip = 0;
    parts.title.textContent = next.title;
    if (still) {
      draw();
      return;
    }
    const distance = before - xOf(shown);
    stopMotion = animate(TAKE_MS, (progress) => {
      slip = distance * (1 - progress);
      draw();
    });
  }

  /** @param {number} ms @param {number} value */
  function glide(ms, value) {
    const fromShown = shown;
    const fromMiddle = middle;
    const fromSlip = slip;
    stopMotion = animate(ms, (progress) => {
      shown = fromShown + (value - fromShown) * progress;
      middle = fromMiddle + (value - fromMiddle) * progress;
      slip = fromSlip * (1 - progress);
      draw();
    });
  }

  return {
    /** @param {DialPicture} next */
    show(next) {
      if (picture?.key !== next.key) {
        take(next);
        return;
      }
      const wasDragging = picture.dragging;
      const changed = picture.value !== next.value || picture.max !== next.max;
      picture = next;
      if (next.dragging) {
        rest();
        slip = 0;
        shown = next.value;
        const reach = ((width() / 2) * REACH) / next.scale.px;
        middle =
          next.dragging === "tape" ? clamp(middle, shown - reach, shown + reach) : next.value;
        draw();
      } else if (wasDragging) {
        shown = next.value; // the last step onto the scale is too small to glide
        draw();
        centerTimer = setTimeout(() => glide(CENTER_MS, next.value), CENTER_AFTER_MS);
      } else if (changed) {
        rest();
        glide(GLIDE_MS, next.value);
      }
    },
    /** Draws it again, e.g. at another size or once the font has loaded. */
    redraw: draw,
    destroy: rest,
  };
}
