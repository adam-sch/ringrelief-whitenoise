import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CATEGORIES } from "@/data/sounds";
import { makeLayout, pictureSize } from "@/features/theme/measure";
import { createKit } from "@/features/theme/scene-driver";
import { createFakeContext, installFakeCanvas } from "@/features/theme/testing/fake-canvas";
import { themes } from ".";
import { DEFAULT_THEME, THEMES } from "./list";

/** What every theme has to keep to: docs/decisions/0009-themes.md, and README.md here. */

const HEX = /^#[\da-f]{6}([\da-f]{2})?$/;
const read = (file) => readFileSync(path.resolve(file), "utf8");
/** CSS and code without their comments. */
const withoutComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** @param {string} color @param {string} [under] what lies behind a color that shows through */
function luminance(color, under = "#000000") {
  const parts = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const alpha = color.length > 7 ? parseInt(color.slice(7), 16) / 255 : 1;
  const behind = parts(under);
  const [r, g, b] = parts(color)
    .map((part, i) => part * alpha + behind[i] * (1 - alpha))
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(front, back, under) {
  const [dark, light] = [luminance(front), luminance(back, under)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

describe("the list", () => {
  it("has every theme once, with the default among them", () => {
    const ids = THEMES.map((theme) => theme.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Ids are stored on people's phones. Add to this line, never change it.
    expect(ids).toEqual(expect.arrayContaining(["lantern", "water", "timber"]));
    expect(THEMES).toContain(DEFAULT_THEME);
    expect(themes.map((theme) => theme.id)).toEqual(ids);
  });

  it("has a folder for each theme, and only for those", () => {
    const folders = readdirSync("src/themes").filter((name) =>
      statSync(path.join("src/themes", name)).isDirectory(),
    );
    expect(folders.sort()).toEqual([...THEMES.map((theme) => theme.id), "kit"].sort());
    for (const { id } of THEMES) {
      expect(read("src/themes/styles.css")).toContain(`@import "./${id}/${id}.css";`);
    }
  });
});

describe("colors", () => {
  it("are written nowhere but in the themes", () => {
    // Themes write art colors in their scenes; everything else uses the tokens.
    const folders = ["src/themes", "src/features/theme", "src/app", "src/features/mixer"];
    const files = folders.flatMap((folder) =>
      readdirSync(folder, { recursive: true }).map((name) => path.join(folder, name)),
    );
    const others = files.filter((file) => /\.(css|jsx)$/.test(file) && !/\.test\.jsx$/.test(file));
    expect(others.length).toBeGreaterThan(5);
    for (const file of others) {
      const found = withoutComments(read(file)).match(
        /#[\da-f]{3,8}\b|\b(rgb|hsl|oklch|oklab)a?\(/gi,
      );
      expect(found, file).toBeNull();
    }
  });
});

describe.each(themes)("theme $id", (theme) => {
  const { id, name, line, scale, colors } = theme;
  const { dyes, "logo-light": logoLight, ...tokens } = colors;

  it("has the shape of a theme", () => {
    expect(id).toMatch(/^[a-z][a-z-]*$/);
    expect(name).toBeTruthy();
    expect(line.length).toBeLessThan(90);
    expect(["middle", "under", "row"]).toContain(scale);
    expect(theme.scene).toBeTypeOf("function");
  });

  it("has every color token, as hex", () => {
    const names = Object.keys(DEFAULT_THEME.colors).sort();
    expect(Object.keys(colors).sort()).toEqual(names);
    for (const [token, value] of Object.entries(tokens)) {
      expect(value, token).toMatch(HEX);
      if (!["row", "sheet"].includes(token)) expect(value, token).toHaveLength(7);
    }
    expect(Object.keys(dyes).sort()).toEqual(CATEGORIES.map((category) => category.id).sort());
    for (const [category, value] of Object.entries(dyes)) {
      expect(value, category).toMatch(/^#[\da-f]{6}$/);
    }
    expect(logoLight).toBeGreaterThan(0.4);
    expect(logoLight).toBeLessThanOrEqual(0.75);
  });

  it("is dark, by role", () => {
    const limits = [
      [0.035, ["background", "sky", "card", "sheet", "row", "play"]],
      [0.06, ["line", "trough", "chip-on"]],
      [0.15, ["rail", "bar"]],
      [0.42, ["knob", "held", "accent", "fill", "star", "ember", "danger"]],
      [0.56, ["foreground", "ivory", "muted", "play-ink", "chip-on-ink"]],
    ];
    expect(limits.flatMap(([, names]) => names).sort()).toEqual(Object.keys(tokens).sort());
    for (const [most, names] of limits) {
      for (const token of names) {
        expect(luminance(tokens[token], tokens.background), token).toBeLessThanOrEqual(most);
      }
    }
    for (const [category, value] of Object.entries(dyes)) {
      expect(luminance(value), category).toBeLessThanOrEqual(0.15);
    }
  });

  it("can be read on every ground", () => {
    const { background } = tokens;
    for (const ground of ["background", "sky", "card", "sheet", "row"]) {
      for (const ink of ["foreground", "ivory", "muted", "danger"]) {
        expect(
          contrast(tokens[ink], tokens[ground], background),
          `${ink} on ${ground}`,
        ).toBeGreaterThan(4.5);
      }
      for (const part of ["knob", "held", "accent", "fill", "star"]) {
        expect(
          contrast(tokens[part], tokens[ground], background),
          `${part} on ${ground}`,
        ).toBeGreaterThan(3);
      }
    }
    expect(contrast(tokens["play-ink"], tokens.play)).toBeGreaterThan(4.5);
    expect(contrast(tokens["chip-on-ink"], tokens["chip-on"])).toBeGreaterThan(4.5);
  });

  it("keeps its CSS below its attribute, and brings no file but code and CSS", () => {
    const css = withoutComments(read(`src/themes/${id}/${id}.css`));
    expect(css).not.toMatch(/@import|url\(/);
    // Selectors at the top, also inside @media and the like; what is nested in a rule follows it.
    const open = [];
    for (const [, head, sign] of css.matchAll(/([^{};]*)([{};])/g)) {
      if (sign === "{") {
        const text = head.trim();
        const isGroup = /^@(media|supports|container|layer)/.test(text);
        if (!isGroup && !open.includes("rule")) {
          for (const selector of text.split(/,(?![^(]*\))/)) {
            expect(selector.trim().startsWith(`[data-theme="${id}"]`), selector).toBe(true);
          }
        }
        open.push(isGroup ? "group" : "rule");
      } else if (sign === "}") open.pop();
    }
    expect(open).toEqual([]);
    for (const file of readdirSync(`src/themes/${id}`, { recursive: true })) {
      expect(file).toMatch(/(\.js|\.css|^[^.]+)$/);
    }
  });

  describe("its scene", () => {
    beforeEach(() => {
      installFakeCanvas();
    });
    afterEach(() => vi.restoreAllMocks());

    const SIZES = [
      [412, 915, 2.625],
      [360, 740, 3],
      [740, 360, 2],
      [1280, 800, 1],
      [320, 480, 1],
      [3840, 2160, 1],
      [1, 1, 1],
    ];
    const SOUNDS = [0, 1, 5, 12, CATEGORIES.length].map((count) =>
      CATEGORIES.slice(0, count).map(({ id: category }, i) => ({
        id: `sound-${i}`,
        category,
        level: [0, 0.004, 0.5, 1][i % 4],
        drift: 1.12,
      })),
    );
    const makeFrame = (layout, changes) => ({
      time: 0,
      step: 0.125,
      still: false,
      playing: true,
      resting: false,
      dragging: false,
      covered: false,
      sounds: SOUNDS[2],
      held: {
        key: "sound-1",
        on: true,
        place: "row",
        knob: { x: layout.width * 0.4, y: layout.foot.top - 20.5 },
        seen: 1,
        bar: { from: 0, to: layout.width * 0.4 },
        needle: { x: 60.5, from: -9000, to: 9000, fillFrom: -9000, fillTo: 60.5 },
        since: 0,
      },
      rows: { top: layout.rowsTop, bottom: layout.foot.top },
      sheet: null,
      master: null,
      quiet: [{ left: 10, top: 20, right: 80, bottom: 50 }],
      ...changes,
    });

    it.each(SIZES)("draws at %i x %i, density %d", (width, height, density) => {
      const layout = makeLayout(pictureSize(width, height, density), scale);
      const scene = theme.scene(createKit(colors));
      scene.layout(layout);
      const g = createFakeContext(document.createElement("canvas"));
      const { held } = makeFrame(layout);
      const box = { left: 0, top: 10, right: layout.width, bottom: 90 };
      const frames = [
        ...SOUNDS.map((sounds) => ({ sounds })),
        { held: null },
        { held: { ...held, needle: null } },
        { held: { ...held, on: false, seen: 0 } },
        { held: { ...held, place: "sheet" }, covered: true, rows: null, sheet: box },
        { held: { ...held, place: "master" }, master: { top: 200, bottom: 208 } },
        { playing: false, held: null, sounds: [], rows: null, quiet: [] },
        { resting: true, still: true, step: 0 },
        { still: true, step: 0, time: 30_000 },
        { step: 0 },
      ];
      frames.forEach((changes, i) => {
        g.reset(); // as the driver does before every picture
        g.calls.length = 0;
        const frame = Object.freeze(makeFrame(layout, { time: i * 0.125, ...changes }));
        expect(() => scene.draw(g, frame), JSON.stringify(changes)).not.toThrow();
        expect(g.calls.length).toBeGreaterThan(0);
        expect(g.depth).toBe(0);
      });
    });

    it("draws the same still picture whatever came before", () => {
      const layout = makeLayout(pictureSize(412, 915, 1), scale);
      const draw = (before) => {
        const g = createFakeContext(document.createElement("canvas"));
        const scene = theme.scene(createKit(colors));
        scene.layout(layout);
        before.forEach((changes) => scene.draw(g, makeFrame(layout, changes)));
        g.reset();
        g.calls.length = 0;
        scene.draw(g, makeFrame(layout, { still: true, step: 0, time: 5 }));
        return JSON.stringify(
          g.calls.map((call) => call.filter((part) => typeof part !== "object")),
        );
      };
      expect(draw([{ held: null }, { playing: false, sounds: SOUNDS[4], time: 1 }])).toBe(draw([]));
    });
  });
});
