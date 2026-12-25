import { describe, expect, it } from "vitest";
import { DEFAULT_THEME } from "@/themes/list";
import { loadThemeId, storeThemeId, THEME_KEY } from "./theme-storage";

const fail = () => {
  throw new Error("blocked");
};
const blocked = { getItem: fail, setItem: fail };

describe("theme storage", () => {
  it("shows the default until one is chosen", () => {
    expect(loadThemeId()).toBe(DEFAULT_THEME.id);
    expect(storeThemeId("water")).toBe(true);
    expect(loadThemeId()).toBe("water");
    expect(Object.keys(localStorage)).toEqual([THEME_KEY]); // nothing set aside as damaged
  });

  it("shows the default for an id it doesn't know, and leaves that one stored", () => {
    localStorage.setItem(THEME_KEY, '"from-a-newer-version"');
    expect(loadThemeId()).toBe(DEFAULT_THEME.id);
    expect(localStorage.getItem(THEME_KEY)).toBe('"from-a-newer-version"');
  });

  it("shows the default for text that is damaged", () => {
    for (const text of ["water", "{", "null", "3", '["water"]', '"toString"', ""]) {
      localStorage.setItem(THEME_KEY, text);
      expect(loadThemeId()).toBe(DEFAULT_THEME.id);
    }
  });

  it("works without storage", () => {
    expect(loadThemeId(blocked)).toBe(DEFAULT_THEME.id);
    expect(storeThemeId("water", blocked)).toBe(false);
  });
});
