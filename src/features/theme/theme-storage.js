import { createSafeStorage, readJson, writeJson } from "@/features/mixer/safe-storage";
import { DEFAULT_THEME, THEMES } from "@/themes/list";

/**
 * The theme belongs to this device, like the volume maximum: it is never part of a mix, a
 * share link or a backup, so none of those can make a dark room brighter.
 */
export const THEME_KEY = "ringrelief:theme:v1";

/**
 * @param {import("@/features/mixer/safe-storage").TextStorage} [storage]
 * @returns {string} the id to show: the default when none is stored, or one this version
 *   doesn't know. That one stays stored, for the version that does.
 */
export function loadThemeId(storage = createSafeStorage()) {
  const saved = readJson(storage, THEME_KEY);
  return THEMES.some((theme) => theme.id === saved) ? saved : DEFAULT_THEME.id;
}

/**
 * @param {string} id
 * @param {import("@/features/mixer/safe-storage").TextStorage} [storage]
 * @returns {boolean} false when it could not be saved; it then lasts only for this visit
 */
export function storeThemeId(id, storage = createSafeStorage()) {
  return writeJson(storage, THEME_KEY, id);
}
