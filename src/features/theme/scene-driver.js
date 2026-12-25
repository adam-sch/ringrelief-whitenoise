import { makeLayout, measureFrame, measurePlaces, pictureSize } from "./measure";

/** Between two pictures while playing. */
export const STEP_MS = 125;
/** After a change the picture follows at the screen's own pace for this long. */
export const FOLLOW_MS = 800;
/** It goes on while something it measures still moves, but no longer than this. */
export const LONGEST_FOLLOW_MS = 4000;
/** One theme fading over the other. */
export const FADE_MS = 900;
/** Longer than this for a picture is too long... */
export const BUDGET_MS = 24;
/** ...and after this many in a row the scene only gets still pictures. */
export const SLOW_PICTURES = 8;
/** How long a scene that is too slow has to be left alone before its next picture. */
export const QUIET_MS = 300;

/** A scene that failed gets another chance this many times, until another theme is chosen. */
export const MOST_RETRIES = 3;

/** A window too low for the usual screen: the page scrolls, without a picture. See plain.css. */
export const PLAIN_PAGE = "(height <= 300px), (width <= 479px) and (min-aspect-ratio: 1/1)";

const LONGEST_STEP_S = 0.25;
const LONG_AGO_S = 60;

/**
 * What the mixer tells the picture: plain data, made anew for every render.
 *
 * @typedef {object} PictureInput
 * @property {boolean} playing
 * @property {boolean} dragging
 * @property {{ id: string, category: string, level: number }[]} sounds
 * @property {{ key: string, on: boolean, place: "row" | "sheet" | "master" } | null} held
 * @property {boolean} covered
 */

/** @param {number} width @param {number} height */
function createSurface(width, height) {
  const image = document.createElement("canvas");
  image.width = Math.max(1, Math.round(width));
  image.height = Math.max(1, Math.round(height));
  return { g: image.getContext("2d"), image };
}

/**
 * What a scene may use of the browser, and no more.
 *
 * @param {import("@/themes/list").ThemeColors} colors
 * @returns {import("@/themes/scene-types").Kit}
 */
export function createKit(colors) {
  return {
    colors: structuredClone(colors),
    surface: createSurface,
    bake(layer) {
      const { g, image } = createSurface(layer.width, layer.height);
      const data = g.createImageData(layer.width, layer.height);
      data.data.set(new Uint8ClampedArray(layer.pixels.buffer));
      g.putImageData(data, 0, 0);
      return image;
    },
  };
}

/**
 * Runs the scene of a theme on a canvas. The scene only draws; everything else is decided
 * here: when a picture is due, what it shows, and that a broken or slow scene never harms
 * the mixer.
 *
 * - While playing it draws in steps. Paused, at rest or with reduced motion it draws only
 *   after a change, and the last picture stays.
 * - Hidden, with forced colors or in a very low window it draws nothing.
 * - `data-scene="on"` on `<html>` says that a good picture is there. Without it the mixer
 *   paints its own grounds.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {() => Record<string, number>} options.readDrift each sound's gain from drift
 * @param {() => Parameters<typeof measureFrame>[2]} options.readNeedle
 * @returns {{ update: (theme: import("@/themes").Theme, input: PictureInput) => void, stop: () => void }}
 */
export function startSceneDriver(canvas, { readDrift, readNeedle }) {
  const g = canvas.getContext("2d");
  if (!g) return { update() {}, stop() {} };

  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = window.matchMedia("(forced-colors: active)");
  const plainPage = window.matchMedia(PLAIN_PAGE);
  const mustNotDraw = () => forcedColors.matches || plainPage.matches;

  /** @type {import("@/themes").Theme | null} */
  let theme = null;
  /** @type {PictureInput | null} */
  let input = null;
  /** @type {import("@/themes/scene-types").Scene | null} */
  let scene = null;
  /** @type {import("@/themes/scene-types").Layout | null} */
  let layout = null;
  /** Where things stood when they were last seen. A sheet can hide the rows or the scale. */
  let places = {};
  /** The still things may stand elsewhere now. */
  let placesChanged = true;
  let broken = false;
  let retries = 0;
  let lost = false;
  let slowPictures = 0;

  /** @type {{ picture: CanvasImageSource, since: number } | null} the theme before this one */
  let fade = null;
  let changedAt = -Infinity;
  /** All came to rest after the last change, and the layout was looked at again. */
  let settled = false;
  let lastSeen = "";
  let lastPictureAt = 0;
  let takenAt = -Infinity;
  /** Seconds of motion so far. */
  let time = 0;

  let nextFrame = 0;
  let nextStep = 0;

  const isResting = () => root.dataset.resting !== undefined;
  const isTooSlow = () => slowPictures >= SLOW_PICTURES;
  const mayMove = () => !reducedMotion.matches && !isTooSlow();
  const isRunning = () => input.playing && !isResting() && mayMove();
  const canDraw = () => theme && input && !broken && !lost && !document.hidden && !mustNotDraw();

  function cancel() {
    window.cancelAnimationFrame(nextFrame);
    window.clearTimeout(nextStep);
    nextFrame = 0;
    nextStep = 0;
  }

  /** No picture: the plain page color, and the mixer's own grounds. */
  function clear() {
    cancel();
    scene = null;
    layout = null;
    fade = null;
    delete root.dataset.scene;
    g.reset();
  }

  function handleChange() {
    if (!canDraw()) return;
    changedAt = window.performance.now();
    settled = false;
    window.clearTimeout(nextStep);
    nextStep = 0;
    if (isTooSlow()) {
      nextStep = window.setTimeout(requestPicture, QUIET_MS);
    } else {
      requestPicture();
    }
  }

  function requestPicture() {
    nextFrame ||= window.requestAnimationFrame(() => {
      nextFrame = 0;
      drawPicture();
    });
  }

  /** @returns {boolean} whether the scene was laid out anew */
  function arrange() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    placesChanged = false;
    places = { ...places, ...measurePlaces() };
    const size = pictureSize(innerWidth, innerHeight, devicePixelRatio);
    const next = makeLayout(size, theme.scale, places);
    if (layout && JSON.stringify(next) === JSON.stringify(layout)) return false;
    if (canvas.width !== next.width || canvas.height !== next.height) {
      canvas.width = next.width;
      canvas.height = next.height;
      fade = null; // it is a picture of the old size
    }
    canvas.style.width = `${next.width * next.px}px`;
    canvas.style.height = `${next.height * next.px}px`;
    layout = next;
    scene.layout(structuredClone(next));
    return true;
  }

  function drawPicture() {
    if (!canDraw()) return;
    const now = window.performance.now();
    const running = isRunning();
    const step = Math.min(LONGEST_STEP_S, (now - lastPictureAt) / 1000);
    lastPictureAt = now;
    if (running) time += step;
    if (fade && (!mayMove() || now - fade.since >= FADE_MS)) fade = null;

    try {
      scene ??= theme.scene(createKit(theme.colors));
      let arranged = placesChanged || !layout ? arrange() : false;

      const { hand, ...seen } = measureFrame(layout, input, readNeedle());
      const nowSeen = JSON.stringify([hand, seen]);
      const isMoving = nowSeen !== lastSeen && now - changedAt < LONGEST_FOLLOW_MS;
      lastSeen = nowSeen;
      const following = mayMove() && (now - changedAt < FOLLOW_MS || isMoving);
      if (!following && !settled) {
        // The moment to look where the still things are now.
        settled = true;
        arranged = arrange() || arranged;
      }

      const still = !running && !following && !fade;
      const drift = readDrift();
      const frame = {
        time,
        step: still ? 0 : step,
        still,
        playing: input.playing,
        resting: isResting(),
        dragging: input.dragging,
        covered: input.covered,
        sounds: input.sounds.map((sound) => ({ ...sound, drift: drift[sound.id] ?? 1 })),
        held: hand && {
          ...input.held,
          ...hand,
          since: still ? LONG_AGO_S : Math.min(LONG_AGO_S, (now - takenAt) / 1000),
        },
        ...seen,
      };

      g.reset();
      g.imageSmoothingEnabled = false;
      g.save();
      const began = window.performance.now();
      scene.draw(g, frame);
      const took = window.performance.now() - began;
      g.restore();
      // Once too slow it stays so: a quick picture now and then doesn't change that.
      if (!arranged && !isTooSlow()) slowPictures = took > BUDGET_MS ? slowPictures + 1 : 0;
      if (fade) {
        g.globalAlpha = 1 - (now - fade.since) / FADE_MS;
        g.drawImage(fade.picture, 0, 0);
      }
      root.dataset.scene = "on";

      if (still) return;
      if (following || fade) requestPicture();
      else nextStep = window.setTimeout(drawPicture, STEP_MS);
    } catch (error) {
      broken = true;
      clear();
      places = {};
      console.error(`The picture of the theme "${theme.id}" failed`, error);
    }
  }

  function handlePlacesChange() {
    placesChanged = true;
    handleChange();
  }
  /** Another size or a new look at the page: what went wrong may have been about the old one. */
  function tryAgain() {
    // Not while nothing may be drawn: that would use up a try for nothing.
    if (!broken || retries >= MOST_RETRIES || document.hidden || mustNotDraw()) return;
    broken = false;
    retries++;
  }
  function handleResize() {
    tryAgain();
    places = {};
    handlePlacesChange();
  }
  /** Hidden and forced colors: nothing is drawn, and all of it is caught up with afterwards. */
  function handleViewChange() {
    if (mustNotDraw()) clear();
    tryAgain();
    slowPictures = 0; // it may have been the phone that was busy, not the scene
    if (canDraw()) handlePlacesChange();
    else cancel();
  }
  function handleLost() {
    lost = true;
    clear();
  }
  function handleRestored() {
    lost = false;
    handlePlacesChange();
  }

  const rest = new window.MutationObserver(handleChange);
  rest.observe(root, { attributeFilter: ["data-resting"] });
  const events = [
    [window, "resize", handleResize],
    [document, "scroll", handleChange, { capture: true, passive: true }],
    [document, "visibilitychange", handleViewChange],
    [document.fonts, "loadingdone", handlePlacesChange],
    [reducedMotion, "change", handleChange],
    [forcedColors, "change", handleViewChange],
    [plainPage, "change", handleViewChange],
    [canvas, "contextlost", handleLost],
    [canvas, "contextrestored", handleRestored],
  ];
  for (const [target, ...listener] of events) target?.addEventListener(...listener);

  return {
    update(nextTheme, nextInput) {
      const themeChanged = nextTheme !== theme;
      if (!themeChanged && JSON.stringify(nextInput) === JSON.stringify(input)) return;
      if (input && nextInput.held?.key !== input.held?.key) {
        takenAt = window.performance.now();
      }
      input = nextInput;
      if (themeChanged) {
        if (scene && mayMove() && canDraw()) {
          // What is on screen now, which may itself be a fade that hasn't ended.
          const copy = createSurface(canvas.width, canvas.height);
          copy.g.drawImage(canvas, 0, 0);
          fade = { picture: copy.image, since: window.performance.now() };
        }
        theme = nextTheme;
        scene = null;
        layout = null;
        broken = false;
        retries = 0;
        slowPictures = 0;
      }
      handleChange();
    },
    stop() {
      clear();
      rest.disconnect();
      for (const [target, ...listener] of events) target?.removeEventListener(...listener);
    },
  };
}
