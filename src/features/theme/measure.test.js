import { afterEach, describe, expect, it } from "vitest";
import { makeLayout, measurePlaces, MOST_PIXELS, pictureSize } from "./measure";

afterEach(() => document.body.replaceChildren());

describe("pictureSize", () => {
  it("gives an art pixel a whole number of the screen's pixels", () => {
    expect(pictureSize(412, 915, 1)).toEqual({ width: 206, height: 458, px: 2, shape: "tall" });
    const phone = pictureSize(412, 915, 2.625);
    expect(phone.px * 2.625).toBeCloseTo(5);
    expect(phone.width * phone.px).toBeGreaterThanOrEqual(412);
    expect(phone.height * phone.px).toBeGreaterThanOrEqual(915);
  });

  it("knows a phone on its side from a wide screen", () => {
    expect(pictureSize(740, 360, 2).shape).toBe("side");
    expect(pictureSize(1280, 800, 1)).toMatchObject({ shape: "wide", px: 3 });
  });

  it("never makes more pixels than a scene can paint quickly", () => {
    for (const [width, height, density] of [
      [3840, 2160, 1],
      [7680, 4320, 1],
      [2560, 1440, 1.5],
    ]) {
      const size = pictureSize(width, height, density);
      expect(size.width * size.height).toBeLessThanOrEqual(MOST_PIXELS);
      expect(size.width * size.px).toBeGreaterThanOrEqual(width);
    }
  });

  it("survives a window without a size", () => {
    expect(pictureSize(0, 0, 1)).toMatchObject({ width: 1, height: 1 });
  });
});

describe("layout", () => {
  const size = pictureSize(400, 800, 1);

  it("has every field even when nothing was found", () => {
    const layout = makeLayout(size, "middle");
    expect(layout).toMatchObject({ column: { left: 0, right: 200 }, words: [] });
    for (const at of [layout.rowsTop, layout.foot.top, layout.scale.top, layout.scale.bottom]) {
      expect(Number.isInteger(at)).toBe(true);
    }
    expect(layout.scale.top).toBeGreaterThan(layout.foot.top);
    expect(layout.play.y).toBeLessThan(400);
  });

  it("has no scale of its own when that is in the row", () => {
    const scale = { left: 0, top: 100, right: 400, bottom: 160 };
    expect(makeLayout(size, "row", { scale }).scale).toBeNull();
    expect(makeLayout(size, "under", { scale }).scale).toEqual({ top: 50, bottom: 80 });
  });

  it("measures places as if nothing were scrolled, and leaves out what has no size", () => {
    document.body.innerHTML =
      '<div id="scroller"><div data-place="head"></div></div><div data-place="scale"></div>';
    const box = { left: 20, top: -30, right: 120, bottom: 10, width: 100, height: 40 };
    document.querySelector('[data-place="head"]').getBoundingClientRect = () => box;
    document.querySelector("#scroller").scrollTop = 50;
    expect(measurePlaces()).toEqual({ head: { left: 20, top: 20, right: 120, bottom: 60 } });
  });

  it("knows that what stands beside the scrolled part doesn't scroll with it", () => {
    document.body.innerHTML = `<div style="position: relative">
        <div id="scroller"><div style="position: absolute" data-place="head">
          <div data-place="logo"></div></div></div></div>`;
    const box = { left: 20, top: 10, right: 120, bottom: 50, width: 100, height: 40 };
    for (const name of ["head", "logo"]) {
      document.querySelector(`[data-place="${name}"]`).getBoundingClientRect = () => box;
    }
    document.querySelector("#scroller").scrollTop = 50;
    const place = { left: 20, top: 10, right: 120, bottom: 50 };
    expect(measurePlaces()).toEqual({ head: place, logo: place });
    // Where the scrolled part is what it is placed in, it does.
    document.querySelector("#scroller").style.position = "relative";
    expect(measurePlaces().logo.top).toBe(60);
  });
});
