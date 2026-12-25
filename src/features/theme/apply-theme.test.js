import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME, THEMES } from "@/themes/list";
import { applyTheme, themeScript, themeStyle } from "./apply-theme";
import { THEME_KEY } from "./theme-storage";

const root = document.documentElement;
const bars = () => [...document.querySelectorAll('meta[name="theme-color"]')];
/** Runs the text the way the page does. */
const runScript = () => new Function(themeScript())();

beforeEach(() => {
  delete root.dataset.theme;
  bars().forEach((meta) => meta.remove());
});
afterEach(() => vi.restoreAllMocks());

describe("head script", () => {
  it("shows the stored theme, exactly as applyTheme does", () => {
    for (const theme of THEMES) {
      bars().forEach((meta) => meta.remove());
      localStorage.setItem(THEME_KEY, JSON.stringify(theme.id));
      runScript();
      const made = [root.dataset.theme, bars().map((meta) => meta.content)];
      expect(made).toEqual([theme.id, [theme.colors.sky]]);
      applyTheme(theme);
      expect([root.dataset.theme, bars().map((meta) => meta.content)]).toEqual(made);
    }
  });

  it("shows the default for anything else", () => {
    for (const text of [
      null,
      "water",
      "{",
      '"unknown"',
      '"toString"',
      '"__proto__"',
      "null",
      "[]",
    ]) {
      if (text === null) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, text);
      runScript();
      expect(root.dataset.theme).toBe(DEFAULT_THEME.id);
      expect(bars().at(-1).content).toBe(DEFAULT_THEME.colors.sky);
    }
  });

  it("shows the default when storage is blocked", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    runScript();
    expect(root.dataset.theme).toBe(DEFAULT_THEME.id);
  });

  it("can stand in a page", () => {
    expect(themeScript()).not.toMatch(/<\/|<!--/);
    expect(themeStyle()).not.toContain("<");
  });
});

describe("applyTheme", () => {
  it("puts back what a rebuilt page has lost, with one color for the browser bar", () => {
    const [, second] = THEMES;
    applyTheme(second);
    applyTheme(second);
    expect(bars().map((meta) => meta.content)).toEqual([second.colors.sky]);
    root.dataset.theme = DEFAULT_THEME.id;
    bars()[0].remove();
    applyTheme(second);
    expect(root.dataset.theme).toBe(second.id);
    expect(bars().map((meta) => meta.content)).toEqual([second.colors.sky]);
  });
});

describe("theme style", () => {
  it("has the default on :root and every other theme below its attribute", () => {
    const rules = themeStyle().split("\n");
    expect(rules).toHaveLength(THEMES.length);
    rules.forEach((rule, i) => {
      const { id, colors } = THEMES[i];
      expect(
        rule.startsWith(id === DEFAULT_THEME.id ? ":root{" : `:root[data-theme="${id}"]{`),
      ).toBe(true);
      expect(rule).toContain(`--held:${colors.held};`);
      expect(rule).toContain(`--dye-rain:${colors.dyes.rain};`);
      expect(rule).toContain(`--logo-light:${colors["logo-light"]};`);
    });
  });
});
