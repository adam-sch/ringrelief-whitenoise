import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUDGET_MS,
  FADE_MS,
  FOLLOW_MS,
  LONGEST_FOLLOW_MS,
  MOST_RETRIES,
  QUIET_MS,
  SLOW_PICTURES,
  startSceneDriver,
  STEP_MS,
} from "./scene-driver";
import { installFakeCanvas } from "./testing/fake-canvas";

const root = document.documentElement;
const media = {};
let contextOf;
let canvas;
let driver;
let needle;

/** @type {import("./scene-driver").PictureInput} */
const PAUSED = {
  playing: false,
  dragging: false,
  covered: false,
  sounds: [{ id: "rain", category: "rain", level: 0.5 }],
  held: { key: "rain", on: true, place: "row" },
};
const PLAYING = { ...PAUSED, playing: true };

/** A theme whose scene notes what it was given, and takes `cost` ms for a picture. */
function createTheme(id = "test") {
  const theme = {
    id,
    scale: "middle",
    colors: { background: "#000000", dyes: {} },
    cost: 0,
    layouts: [],
    frames: [],
    made: 0,
    scene(kit) {
      theme.made++;
      theme.kit = kit;
      return {
        layout: (layout) => theme.layouts.push(layout),
        draw(g, frame) {
          theme.frames.push(frame);
          spent += theme.cost;
          g.fillRect(0, 0, 1, 1);
        },
      };
    },
  };
  return theme;
}

/** Time that drawing takes: the fake clock stands still while code runs. */
let spent = 0;

function placeElement(attributes, [left, top, width, height], parent = document.body) {
  const element = document.createElement("div");
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.box = [left, top, width, height];
  element.getBoundingClientRect = () => {
    const [x, y, w, h] = element.box;
    return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
  };
  parent.append(element);
  return element;
}

function setMedia(name, matches) {
  media[name].matches = matches;
  media[name].dispatchEvent(new Event("change"));
}

function setHidden(hidden) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Lets everything that follows a change come to rest. */
const settle = () => vi.advanceTimersByTime(LONGEST_FOLLOW_MS + 500);

/** How many pictures are drawn in this many ms. */
function picturesIn(theme, ms) {
  const before = theme.frames.length;
  vi.advanceTimersByTime(ms);
  return theme.frames.length - before;
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "Date",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  });
  spent = 0;
  const now = performance.now.bind(performance);
  vi.spyOn(performance, "now").mockImplementation(() => now() + spent);
  for (const name of ["reduced-motion", "forced-colors", "aspect-ratio"]) {
    media[name] = Object.assign(new EventTarget(), { matches: false });
  }
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => media[Object.keys(media).find((name) => query.includes(name))],
  );
  window.innerWidth = 400;
  window.innerHeight = 800;
  window.devicePixelRatio = 1;
  contextOf = installFakeCanvas();
  canvas = document.createElement("canvas");
  document.body.append(canvas);
  needle = { x: 200, from: 0, to: 400, fillFrom: 0, fillTo: 200 };
  driver = startSceneDriver(canvas, {
    readDrift: () => ({ rain: 0.9 }),
    readNeedle: () => needle,
  });
});

afterEach(() => {
  driver.stop();
  document.body.replaceChildren();
  delete root.dataset.resting;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("scene driver", () => {
  it("draws in steps while playing", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    expect(picturesIn(theme, 2000)).toBe(2000 / STEP_MS);
    expect(theme.frames.at(-1)).toMatchObject({
      playing: true,
      still: false,
      step: STEP_MS / 1000,
    });
    expect(root.dataset.scene).toBe("on");
  });

  it("follows a change while paused, ends with a still picture, and then draws nothing", () => {
    const theme = createTheme();
    driver.update(theme, PAUSED);
    settle();
    expect(theme.frames.at(-1)).toMatchObject({ still: true, step: 0, time: 0 });
    expect(picturesIn(theme, 60_000)).toBe(0);

    driver.update(theme, { ...PAUSED, dragging: true });
    expect(picturesIn(theme, 100)).toBeGreaterThan(3);
    settle();
    expect(theme.frames.at(-1)).toMatchObject({ still: true, dragging: true });
    expect(theme.frames.filter((frame) => frame.still)).toHaveLength(2);
  });

  it("ignores an input that says the same again", () => {
    const theme = createTheme();
    driver.update(theme, PAUSED);
    settle();
    driver.update(theme, structuredClone(PAUSED));
    expect(picturesIn(theme, 1000)).toBe(0);
  });

  it("goes on as long as something it measures still slides, but not forever", () => {
    const theme = createTheme();
    placeElement({ "data-knob": "" }, [195, 200, 10, 16]);
    driver.update(theme, PAUSED);
    settle();
    driver.update(theme, { ...PAUSED, covered: true });
    const slide = setInterval(() => (needle = { ...needle, x: needle.x + 1 }), 10);
    vi.advanceTimersByTime(FOLLOW_MS + 500);
    const drawing = theme.frames.at(-1);
    vi.advanceTimersByTime(LONGEST_FOLLOW_MS);
    clearInterval(slide);
    expect(drawing.still).toBe(false);
    expect(picturesIn(theme, 1000)).toBe(0);
    expect(theme.frames.at(-1).still).toBe(true);
  });

  it("draws after a scroll, which moves the rows", () => {
    const theme = createTheme();
    driver.update(theme, PAUSED);
    settle();
    document.body.dispatchEvent(new Event("scroll")); // doesn't bubble
    settle();
    expect(theme.frames.filter((frame) => frame.still)).toHaveLength(2);
    expect(theme.layouts).toHaveLength(1);
  });

  it("measures the layout again after a resize, and only then paints it again", () => {
    const theme = createTheme();
    placeElement({ "data-place": "foot" }, [0, 500, 400, 300]);
    driver.update(theme, PAUSED);
    settle();
    expect(theme.layouts).toHaveLength(1);
    expect(theme.layouts[0]).toMatchObject({ width: 200, height: 400, px: 2, foot: { top: 250 } });
    expect([canvas.width, canvas.height]).toEqual([200, 400]);
    expect(canvas.style.width).toBe("400px");

    window.innerWidth = 600;
    window.dispatchEvent(new Event("resize"));
    settle();
    expect(theme.layouts).toHaveLength(2);
    expect(theme.layouts[1].width).toBe(300);
    expect(theme.frames.at(-1).still).toBe(true);
  });

  it("notices when the foot has another height, and keeps a place that a sheet hides", () => {
    const theme = createTheme();
    const foot = placeElement({ "data-place": "foot" }, [0, 500, 400, 300]);
    const rows = placeElement({ "data-place": "rows" }, [20, 100, 360, 300]);
    driver.update(theme, PAUSED);
    settle();
    foot.box = [0, 480, 400, 320];
    rows.remove();
    driver.update(theme, { ...PAUSED, covered: true });
    settle();
    expect(theme.layouts).toHaveLength(2);
    expect(theme.layouts[1]).toMatchObject({
      foot: { top: 240 },
      column: { left: 10, right: 190 },
    });
    expect(theme.frames.at(-1).rows).toBeNull();
  });

  it("says what is in hand, in art pixels", () => {
    const theme = createTheme();
    placeElement({ "data-place": "foot" }, [0, 500, 400, 300]);
    const knob = placeElement({ "data-knob": "" }, [195, 200, 10, 16]);
    driver.update(theme, PLAYING);
    settle();
    const { held, sounds } = theme.frames.at(-1);
    expect(held).toMatchObject({
      key: "rain",
      on: true,
      place: "row",
      knob: { x: 100, y: 104 },
      seen: 1,
      bar: { from: 0, to: 100 },
      needle: { x: 100, from: 0, to: 200, fillFrom: 0, fillTo: 100 },
      since: 60,
    });
    expect(sounds).toEqual([{ id: "rain", category: "rain", level: 0.5, drift: 0.9 }]);

    knob.box = [195, 520, 10, 16]; // scrolled behind the foot
    driver.update(theme, { ...PLAYING, held: { ...PLAYING.held, key: "noise" } });
    vi.advanceTimersByTime(100);
    expect(theme.frames.at(-1).held.seen).toBe(0);
    expect(theme.frames.at(-1).held.since).toBeLessThan(0.2);

    knob.remove();
    driver.update(theme, { ...PLAYING, held: null });
    settle();
    expect(theme.frames.at(-1).held).toBeNull();
  });

  it("catches a scene that breaks, and shows the next theme all the same", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    theme.frames.push = () => {
      throw new Error("broken");
    };
    vi.advanceTimersByTime(STEP_MS);
    expect(log).toHaveBeenCalledOnce();
    expect(root.dataset.scene).toBeUndefined();
    expect(contextOf(canvas).calls.at(-1)).toEqual(["reset"]);
    driver.update(theme, PAUSED);
    settle();
    expect(log).toHaveBeenCalledOnce();

    const next = createTheme("next");
    driver.update(next, PAUSED);
    settle();
    expect(next.frames.length).toBeGreaterThan(0);
    expect(root.dataset.scene).toBe("on");
  });

  it("catches a scene that can't even be made or laid out", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = () => {
      throw new Error("broken");
    };
    for (const scene of [fail, () => ({ layout: fail }), () => undefined]) {
      driver.update({ ...createTheme(), scene }, PLAYING);
      settle();
      expect(root.dataset.scene).toBeUndefined();
    }
  });

  it("tries a broken scene again when the page is seen anew, but not for ever", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const theme = createTheme();
    const { push } = theme.frames;
    const fail = () => {
      throw new Error("broken");
    };
    theme.frames.push = fail;
    driver.update(theme, PLAYING);
    settle();
    expect(log).toHaveBeenCalledTimes(1);
    theme.frames.push = push;
    window.dispatchEvent(new Event("resize"));
    settle();
    expect(root.dataset.scene).toBe("on");

    theme.frames.push = fail;
    settle();
    for (let i = 0; i < 6; i++) {
      setHidden(true);
      setHidden(false);
      settle();
    }
    expect(log).toHaveBeenCalledTimes(1 + MOST_RETRIES);
    expect(root.dataset.scene).toBeUndefined();
  });

  it("doesn't use up its tries while nothing may be drawn", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const theme = createTheme();
    const { push } = theme.frames;
    theme.frames.push = () => {
      throw new Error("broken");
    };
    driver.update(theme, PLAYING);
    settle();
    setMedia("forced-colors", true);
    for (let i = 0; i <= MOST_RETRIES; i++) {
      setHidden(true);
      setHidden(false);
      window.dispatchEvent(new Event("resize"));
    }
    theme.frames.push = push;
    setMedia("forced-colors", false);
    settle();
    expect(root.dataset.scene).toBe("on");
  });

  it("leaves a scene that is too slow with one picture after each change", () => {
    const theme = createTheme();
    theme.cost = BUDGET_MS + 10;
    driver.update(theme, PLAYING);
    vi.advanceTimersByTime(STEP_MS * SLOW_PICTURES * 3);
    expect(theme.frames.length).toBeLessThanOrEqual(SLOW_PICTURES + 3);
    expect(theme.frames.at(-1).still).toBe(true);
    expect(picturesIn(theme, 10_000)).toBe(0);

    for (let i = 0; i < 5; i++) {
      driver.update(theme, { ...PLAYING, sounds: [{ ...PLAYING.sounds[0], level: i / 10 }] });
      expect(picturesIn(theme, QUIET_MS / 2)).toBe(0);
    }
    theme.cost = 0;
    expect(picturesIn(theme, 5000)).toBe(1);
    expect(picturesIn(theme, 5000)).toBe(0);

    setHidden(true); // opened again: another chance
    setHidden(false);
    settle();
    expect(picturesIn(theme, 1000)).toBe(1000 / STEP_MS);
  });

  it("forgives a slow picture now and then", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    for (let i = 0; i < SLOW_PICTURES * 3; i++) {
      theme.cost = i % 3 ? BUDGET_MS + 10 : 0;
      vi.advanceTimersByTime(STEP_MS);
    }
    theme.cost = 0;
    expect(picturesIn(theme, 1000)).toBe(1000 / STEP_MS);
  });

  it("starts anew when the canvas was lost and came back", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    const lost = new Event("contextlost", { cancelable: true });
    canvas.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(false); // or it would never come back
    expect(root.dataset.scene).toBeUndefined();
    expect(picturesIn(theme, 1000)).toBe(0);

    canvas.dispatchEvent(new Event("contextrestored"));
    settle();
    expect(theme.made).toBe(2);
    expect(theme.layouts).toHaveLength(2);
    expect(root.dataset.scene).toBe("on");
  });

  it("draws nothing while hidden, and catches up afterwards", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    setHidden(true);
    driver.update(theme, PAUSED);
    expect(picturesIn(theme, 5000)).toBe(0);
    setHidden(false);
    settle();
    expect(theme.frames.at(-1)).toMatchObject({ playing: false, still: true });
  });

  it("stands still at rest, and moves again after a touch", async () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    root.dataset.resting = "";
    await Promise.resolve(); // the observer's turn
    settle();
    expect(theme.frames.at(-1)).toMatchObject({ resting: true, playing: true, still: true });
    const { time } = theme.frames.at(-1);
    expect(picturesIn(theme, 60_000)).toBe(0);

    delete root.dataset.resting;
    await Promise.resolve();
    settle();
    expect(picturesIn(theme, 1000)).toBe(1000 / STEP_MS);
    expect(theme.frames.at(-1).time).toBeLessThan(time + 10); // the hour at rest is no jump
  });

  it("obeys reduced motion, also when it changes while running", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    setMedia("reduced-motion", true);
    expect(picturesIn(theme, 5000)).toBe(1);
    expect(theme.frames.at(-1).still).toBe(true);
    driver.update(theme, { ...PLAYING, dragging: true });
    expect(picturesIn(theme, 5000)).toBe(1);

    setMedia("reduced-motion", false);
    settle();
    expect(picturesIn(theme, 1000)).toBe(1000 / STEP_MS);
  });

  it.each([
    ["with forced colors", "forced-colors"],
    ["in a window too low for it", "aspect-ratio"],
  ])("shows no picture %s", (_, name) => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    setMedia(name, true);
    expect(root.dataset.scene).toBeUndefined();
    expect(picturesIn(theme, 1000)).toBe(0);
    setMedia(name, false);
    settle();
    expect(root.dataset.scene).toBe("on");
  });

  it("fades from one theme to the next, and a second choice replaces the first without a jump", () => {
    const [first, second, third] = ["a", "b", "c"].map(createTheme);
    const fades = () =>
      contextOf(canvas)
        .calls.filter(([name]) => name === "drawImage")
        .map((call) => call.at(-1));
    driver.update(first, PAUSED);
    settle();
    expect(fades()).toEqual([]);

    driver.update(second, PAUSED);
    vi.advanceTimersByTime(FADE_MS / 2);
    const half = fades();
    expect(half[0]).toBeGreaterThan(0.9);
    expect(half.at(-1)).toBeLessThan(0.6);

    driver.update(third, PAUSED);
    vi.advanceTimersByTime(20);
    const calls = contextOf(canvas).calls.filter(([name]) => name === "drawImage");
    const copy = calls.at(-1)[1];
    expect(calls.at(-1).at(-1)).toBeGreaterThan(0.9);
    // It fades from what was on screen, the half finished fade.
    expect(contextOf(copy).calls).toEqual([["drawImage", canvas, 0, 0, 1]]);
    const secondCount = second.frames.length;
    settle();
    expect(second.frames).toHaveLength(secondCount);
    expect(third.frames.at(-1).still).toBe(true);
    const done = fades().length;
    driver.update(third, PLAYING);
    settle();
    expect(fades()).toHaveLength(done);
  });

  it("changes at once with reduced motion", () => {
    setMedia("reduced-motion", true);
    const [first, second] = ["a", "b"].map(createTheme);
    driver.update(first, PLAYING);
    vi.advanceTimersByTime(100);
    driver.update(second, PLAYING);
    vi.advanceTimersByTime(5000);
    expect(second.frames).toHaveLength(1);
    expect(contextOf(canvas).calls.some(([name]) => name === "drawImage")).toBe(false);
  });

  it("puts the context back in order, whatever a scene leaves behind", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    expect(contextOf(canvas).depth).toBe(0);
  });

  it("gives scenes copies, so they can't change what the mixer or another theme uses", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    theme.kit.colors.background = "#ffffff";
    theme.frames.at(-1).sounds[0].level = 1;
    expect(theme.colors.background).toBe("#000000");
    expect(PLAYING.sounds[0].level).toBe(0.5);
  });

  it("stops for good", () => {
    const theme = createTheme();
    driver.update(theme, PLAYING);
    settle();
    driver.stop();
    window.dispatchEvent(new Event("resize"));
    document.dispatchEvent(new Event("scroll"));
    setHidden(false);
    expect(picturesIn(theme, 5000)).toBe(0);
    expect(root.dataset.scene).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does nothing where a canvas can't be drawn on", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const other = startSceneDriver(document.createElement("canvas"), {
      readDrift: () => ({}),
      readNeedle: () => null,
    });
    other.update(createTheme(), PLAYING);
    other.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
