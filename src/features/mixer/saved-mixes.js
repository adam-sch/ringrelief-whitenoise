import { createSafeStorage, readJson, writeJson } from "./safe-storage";

/** Bump the version if the saved shape changes incompatibly. */
export const MIXES_STORAGE_KEY = "ringrelief:mixes:v1";

/** Longest mix name, in characters. */
export const MAX_MIX_NAME_LENGTH = 40;

/**
 * @typedef {object} SavedMix
 * @property {string} name
 * @property {unknown} mix the mix exactly as stored, so sounds this version doesn't know
 *   survive when the list is written again. Pass it through `parseMix` before using it.
 */

/**
 * @param {unknown} saved
 * @returns {SavedMix[]} entries without a usable name are dropped
 */
export function parseSavedMixes(saved) {
  if (!Array.isArray(saved)) {
    return [];
  }
  return saved
    .filter((entry) => typeof entry?.name === "string" && normalizeMixName(entry.name))
    .map((entry) => ({ ...entry, name: normalizeMixName(entry.name) }));
}

/**
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {SavedMix[]} in the order they were first saved
 */
export function loadSavedMixes(storage = createSafeStorage()) {
  return parseSavedMixes(readJson(storage, MIXES_STORAGE_KEY));
}

/**
 * Changes the stored list. It is read again first, so a mix another tab saved since this
 * one last looked is kept.
 *
 * @param {(mixes: SavedMix[]) => SavedMix[]} change
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {{ mixes: SavedMix[], saved: boolean }} the new list, and whether it was saved
 */
export function updateSavedMixes(change, storage = createSafeStorage()) {
  const mixes = change(loadSavedMixes(storage));
  return { mixes, saved: writeJson(storage, MIXES_STORAGE_KEY, mixes) };
}

/**
 * @param {string} name
 * @returns {string} trimmed, with inner whitespace collapsed, and cut to the maximum length
 */
export function normalizeMixName(name) {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_MIX_NAME_LENGTH);
}

/**
 * Adds a mix, or replaces the one with the same name (ignoring case) in place.
 *
 * @param {SavedMix[]} mixes
 * @param {string} name
 * @param {unknown} mix
 * @returns {SavedMix[]}
 */
export function withMix(mixes, name, mix) {
  const normalized = normalizeMixName(name);
  if (!normalized) {
    throw new Error("A mix needs a name");
  }
  const key = normalized.toLowerCase();
  const index = mixes.findIndex((saved) => saved.name.toLowerCase() === key);
  const entry = { name: normalized, mix };
  return index === -1 ? [...mixes, entry] : mixes.with(index, entry);
}

/**
 * Puts a deleted mix back where it was. If its name has been used again since, the list
 * stays as it is.
 *
 * @param {SavedMix[]} mixes
 * @param {number} index
 * @param {SavedMix} entry
 * @returns {SavedMix[]}
 */
export function withMixAt(mixes, index, entry) {
  const key = entry.name.toLowerCase();
  if (mixes.some((saved) => saved.name.toLowerCase() === key)) {
    return mixes;
  }
  return mixes.toSpliced(index, 0, entry);
}

/**
 * @param {SavedMix[]} mixes
 * @param {string} name
 * @returns {SavedMix[]}
 */
export function withoutMix(mixes, name) {
  return mixes.filter((saved) => saved.name !== name);
}
