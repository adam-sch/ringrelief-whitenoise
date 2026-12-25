/*
 * Where things are on the screen, for the scenes: read from the elements the mixer marks
 * with `data-place`, `data-knob` and `data-fill`, and given on in art pixels.
 */

/** More art pixels than this and they get larger, so a huge window costs no more than a large one. */
export const MOST_PIXELS = 300_000;

/** Over this many art pixels something slides behind an edge. */
const EDGE = 14;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * How large an art pixel is, in CSS pixels. Always a whole number of the screen's own pixels:
 * anything else would make some of them wider than others.
 *
 * @param {number} width of the window
 * @param {number} height
 * @param {number} density devicePixelRatio
 * @returns {{ width: number, height: number, px: number, shape: "tall" | "wide" | "side" }}
 *   the size of the picture in art pixels
 */
export function pictureSize(width, height, density) {
  const shape = width > height && height <= 500 ? "side" : width >= 700 ? "wide" : "tall";
  let dots = Math.max(1, Math.round((shape === "wide" ? 3 : 2) * density));
  const size = () => ({
    width: Math.max(1, Math.ceil((width * density) / dots)),
    height: Math.max(1, Math.ceil((height * density) / dots)),
  });
  while (size().width * size().height > MOST_PIXELS) dots++;
  return { ...size(), px: dots / density, shape };
}

/** @returns {DOMRect | null} null when it isn't there or can't be seen */
function boxOf(element) {
  if (!element || element.checkVisibility?.({ visibilityProperty: true }) === false) return null;
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 ? box : null;
}

/**
 * How far an element has been scrolled, px. What is placed `absolute` is scrolled only by
 * something that is around the box it is placed in: the name of the app stands beside the
 * rows on a phone on its side, and stays there.
 *
 * @param {Element} element
 */
function scrollOf(element) {
  let scrolled = 0;
  let isLoose = false;
  for (let at = element; at; at = at.parentElement) {
    const { position } = getComputedStyle(at);
    if (at !== element) {
      if (position !== "static") isLoose = false;
      if (!isLoose) scrolled += at.scrollTop;
    }
    if (position === "fixed") break;
    if (position === "absolute") isLoose = true;
  }
  return scrolled;
}

const all = (name) => [...document.querySelectorAll(`[data-place="${name}"]`)];

/** @typedef {Pick<DOMRect, "left" | "top" | "right" | "bottom">} Rect */

/**
 * The places that stand still, in CSS pixels, as if nothing were scrolled: a picture that
 * stands still must not follow a scroll. What can't be seen now is left out.
 *
 * @typedef {Partial<Record<"logo" | "head" | "rows" | "foot" | "scale" | "play", Rect>>} Places
 * @returns {Places}
 */
export function measurePlaces() {
  const places = {};
  for (const name of ["logo", "head", "rows", "foot", "scale", "play"]) {
    const element = all(name).find(boxOf);
    if (!element) continue;
    const { left, top, right, bottom } = boxOf(element);
    const scrolled = scrollOf(element);
    places[name] = { left, top: top + scrolled, right, bottom: bottom + scrolled };
  }
  return places;
}

/**
 * Turns measured places into a layout. What wasn't found gets a likely place, so a scene can
 * count on every field.
 *
 * @param {ReturnType<typeof pictureSize>} size
 * @param {"middle" | "under" | "row"} scaleAt
 * @param {Places} [places]
 * @returns {import("@/themes/scene-types").Layout}
 */
export function makeLayout(size, scaleAt, places = {}) {
  const { width, height, px } = size;
  const art = (value) => Math.round(value / px);
  const box = ({ left, top, right, bottom }) => ({
    left: art(left),
    top: art(top),
    right: art(right),
    bottom: art(bottom),
  });
  const disc = (place, x, y, r) =>
    place
      ? {
          x: art((place.left + place.right) / 2),
          y: art((place.top + place.bottom) / 2),
          r: art(Math.min(place.right - place.left, place.bottom - place.top) / 2),
        }
      : { x, y, r };
  const { logo, head, rows, foot, scale, play } = places;
  const footTop = foot ? art(foot.top) : Math.round(height * 0.66);
  const scaleTop = footTop + Math.round((height - footTop) * 0.25);
  return {
    ...size,
    column: rows ? { left: art(rows.left), right: art(rows.right) } : { left: 0, right: width },
    rowsTop: rows ? art(rows.top) : art(96),
    foot: { top: footTop },
    scale:
      scaleAt === "row"
        ? null
        : scale
          ? { top: art(scale.top), bottom: art(scale.bottom) }
          : { top: scaleTop, bottom: scaleTop + art(60) },
    logo: disc(logo, art(44), art(44), art(24)),
    play: disc(play, Math.round(width / 2), height - art(48), art(34)),
    words: [head, logo].filter(Boolean).map(box),
  };
}

/**
 * Everything that can move from one picture to the next.
 *
 * @param {import("@/themes/scene-types").Layout} layout
 * @param {import("./scene-driver").PictureInput} input
 * @param {{ x: number, from: number, to: number, fillFrom: number, fillTo: number } | null} needle
 *   in CSS pixels
 */
export function measureFrame({ px, height, column }, { held, covered }, needle) {
  const box = ({ left, top, right, bottom }) => ({
    left: left / px,
    top: top / px,
    right: right / px,
    bottom: bottom / px,
  });
  const boxes = (name) => all(name).map(boxOf).filter(Boolean).map(box);
  const footTop = boxes("foot")[0]?.top ?? height;
  const span = (found, end = height) => {
    if (!found) return null;
    const top = Math.max(0, found.top);
    const bottom = Math.min(end, found.bottom);
    return bottom > top ? { top, bottom } : null;
  };

  const knobBox = held && boxOf(document.querySelector("[data-knob]"));
  let hand = null;
  if (knobBox) {
    const knob = {
      x: (knobBox.left + knobBox.width / 2) / px,
      y: (knobBox.top + knobBox.height / 2) / px,
    };
    const hidden = covered && held.place === "row";
    const inside = Math.min(knob.y / EDGE, (footTop - knob.y) / EDGE);
    const fill = boxOf(document.querySelector("[data-fill]"));
    hand = {
      knob,
      seen: hidden ? 0 : held.place === "master" ? 1 : clamp(inside, 0, 1),
      bar: fill
        ? { from: fill.left / px, to: fill.right / px }
        : { from: Math.min(column.left, knob.x), to: knob.x },
      needle:
        needle && Object.fromEntries(Object.entries(needle).map(([name, x]) => [name, x / px])),
    };
  }
  return {
    hand,
    rows: span(boxes("rows")[0], footTop),
    sheet: boxes("sheet")[0] ?? null,
    master: span(boxes("master")[0]),
    quiet: ["number", "actions", "notice"].flatMap(boxes),
  };
}
