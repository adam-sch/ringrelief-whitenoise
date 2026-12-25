import { lantern } from "./lantern/theme";
import { timber } from "./timber/theme";
import { water } from "./water/theme";

/**
 * What the server and the picker need to know of a theme; its scene is added in index.js.
 *
 * @typedef {object} ThemeInfo
 * @property {string} id stored in the browser: never renamed, never used again
 * @property {string} name shown in the picker
 * @property {string} line one line that says what it looks like
 * @property {"middle" | "under" | "row"} scale where the fine scale and its needle are: the
 *   needle in the middle of the foot, under the knob, or the scale in the row itself
 * @property {ThemeColors} colors
 *
 * Every color token by its name: `card` becomes `--card`, `dyes.rain` becomes `--dye-rain`.
 * "#rrggbb", or "#rrggbbaa" where something may show through. README.md says what each is for.
 * @typedef {Record<string, string | number> & {
 *   dyes: Record<import("@/data/sounds").SoundCategory, string>,
 * }} ThemeColors
 */

/** In the order of the picker. @type {readonly ThemeInfo[]} */
export const THEMES = Object.freeze([lantern, water, timber]);

/** Also what `:root` holds, so the page has colors whatever happens. */
export const DEFAULT_THEME = lantern;
