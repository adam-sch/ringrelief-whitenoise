import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createScaleView, INSET_PX, writeNumber } from "./scale-view";
import { SCALES } from "./scales";

const WIDTH_PX = 410;
/** Finger travel of the whole range. */
const TRAVEL_PX = WIDTH_PX - 2 * INSET_PX;

function setUp(way, picture) {
  document.body.innerHTML = `<div style="--edge: 20px">
    <output data-part="number"></output><div data-part="actions"></div>
    <canvas data-part="scale"></canvas><i data-part="needle"></i></div>`;
  const root = /** @type {HTMLElement} */ (document.body.firstElementChild);
  const canvas = root.querySelector("canvas");
  Object.defineProperty(canvas, "clientWidth", { get: () => WIDTH_PX });
  canvas.getContext = () => null;
  canvas.getBoundingClientRect = () =>
    /** @type {DOMRect} */ ({ left: 0, right: WIDTH_PX, width: WIDTH_PX });
  const view = createScaleView(root, way);
  let now = { key: "a", scale: SCALES.level, max: 100, value: 50, dragging: null, ...picture };
  view.show(now);
  return {
    root,
    view,
    show: (changes) => view.show((now = { ...now, ...changes })),
    text: () => root.querySelector("output").textContent,
    needle: () => view.needle()?.x,
  };
}

describe("the picture of a value", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps the needle in the middle, or straight under the knob", () => {
    const middle = setUp("middle", { value: 20 });
    expect(middle.needle()).toBe(WIDTH_PX / 2);
    const under = setUp("under", { value: 20 });
    expect(under.needle()).toBeCloseTo(INSET_PX + 0.2 * TRAVEL_PX);
    under.show({ dragging: "bar", value: 30 });
    expect(under.needle()).toBeCloseTo(INSET_PX + 0.3 * TRAVEL_PX);
    expect(under.text()).toBe("30.0%");
  });

  it("lets a fine drag push the needle along with the finger, then takes it back", () => {
    const { show, needle } = setUp("middle");
    show({ dragging: "tape", value: 50.5 });
    expect(needle()).toBe(WIDTH_PX / 2 + 0.5 * SCALES.level.px);
    show({ value: 60 });
    expect(needle()).toBeLessThan(WIDTH_PX);
    show({ dragging: null });
    expect(needle()).not.toBe(WIDTH_PX / 2); // not at once: the finger has only just left
    vi.advanceTimersByTime(400);
    expect(needle()).toBe(WIDTH_PX / 2);
  });

  it("goes back to the knob from a fine drag under it", () => {
    const { show, needle } = setUp("under", { value: 20 });
    show({ dragging: "tape", value: 20.5 });
    expect(needle()).toBeCloseTo(INSET_PX + 0.2 * TRAVEL_PX + 40);
    show({ dragging: null });
    vi.advanceTimersByTime(400);
    expect(needle()).toBeCloseTo(INSET_PX + 0.205 * TRAVEL_PX);
  });

  it("points at nothing for a sound that is off", () => {
    const { view, text } = setUp("middle", { on: false });
    expect(view.needle()).toBeNull();
    expect(text()).toBe("Off");
  });

  it("tells how much of the scale is filled, from where the value has no effect", () => {
    const { view } = setUp("middle", { scale: SCALES.balance, value: 5 });
    const middle = WIDTH_PX / 2;
    expect(view.needle()).toMatchObject({
      x: middle,
      fillFrom: middle - 5 * SCALES.balance.px,
      fillTo: middle,
    });
  });

  it("shows a drag of a row's bar on the whole range, in line with the bar", () => {
    const { view, show } = setUp("row");
    show({ dragging: "bar", value: 25 });
    const { from, to, x } = view.needle();
    expect([from, to]).toEqual([INSET_PX, WIDTH_PX - INSET_PX].map((px) => expect.closeTo(px)));
    expect(x).toBeCloseTo(INSET_PX + 0.25 * TRAVEL_PX);
    show({ dragging: null });
    expect(view.needle().to).toBeCloseTo(WIDTH_PX - INSET_PX); // the marks spread a moment later
    vi.advanceTimersByTime(200);
    expect(view.needle()).toMatchObject({ from: 0, to: WIDTH_PX });
    expect(view.needle().x).toBeCloseTo(x);
  });
});

describe("writeNumber", () => {
  const write = (text) => {
    const element = document.createElement("output");
    writeNumber(element, text);
    return element;
  };

  it("makes the words around the digits small", () => {
    expect(write("46.0%").innerHTML).toBe("46.0<small>%</small>");
    expect(write("Up to 30%").innerHTML).toBe("<small>Up to </small>30<small>%</small>");
    expect(write("−4 to +1 dB").innerHTML).toBe("−4<small> to </small>+1<small> dB</small>");
  });

  it("marks a word that stands alone", () => {
    expect(write("Center")).toHaveAttribute("data-word");
    expect(write("Center").textContent).toBe("Center");
    expect(write("6000 Hz")).not.toHaveAttribute("data-word");
  });
});
