import { DEFAULT_THEME, THEMES } from "@/themes/list";
import { THEME_KEY } from "./theme-storage";

/**
 * Shows a theme's colors and shapes: sets the attribute they hang on, and the color of the
 * phone's browser bar.
 *
 * React never renders that meta element. It would add a second one with the default's color
 * when it finds the first one changed before hydration.
 *
 * @param {import("@/themes/list").ThemeInfo} theme
 */
export function applyTheme({ id, colors }) {
  document.documentElement.dataset.theme = id;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  meta.content = colors.sky;
}

/**
 * The same for the page's head, as text: it runs before anything is painted, so a stored
 * theme never shows the default first.
 */
export function themeScript() {
  const bars = Object.fromEntries(THEMES.map(({ id, colors }) => [id, colors.sky]));
  return `(function () {
  var bars = ${JSON.stringify(bars)}, id = null;
  try { id = JSON.parse(localStorage.getItem(${JSON.stringify(THEME_KEY)})); } catch (e) {}
  if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(bars, id)) id = ${JSON.stringify(DEFAULT_THEME.id)};
  document.documentElement.setAttribute("data-theme", id);
  var meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = bars[id];
  document.head.appendChild(meta);
})();`;
}

/** @param {import("@/themes/list").ThemeColors} colors */
function variables({ dyes, ...tokens }) {
  return [
    ...Object.entries(tokens).map(([name, value]) => `--${name}:${value}`),
    ...Object.entries(dyes).map(([category, value]) => `--dye-${category}:${value}`),
  ].join(";");
}

/** Every theme's colors as CSS variables: the default on `:root`, the others below their attribute. */
export function themeStyle() {
  return THEMES.map((theme) => {
    const where = theme === DEFAULT_THEME ? ":root" : `:root[data-theme="${theme.id}"]`;
    return `${where}{${variables(theme.colors)}}`;
  }).join("\n");
}
