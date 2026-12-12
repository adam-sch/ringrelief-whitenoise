import { parseMix } from "./mixer-storage";

/** Bump the version if the saved shape changes incompatibly. */
export const MIXES_STORAGE_KEY = "ringrelief:mixes:v1";

/** Longest mix name, in characters. */
export const MAX_MIX_NAME_LENGTH = 40;

/**
 * @typedef {object} SavedMix
 * @property {string} name
 * @property {import("./mixer-state").Mix} mix
 */

/**
 * @param {Storage} [storage]
 * @returns {SavedMix[]} in the order they were first saved; invalid entries are dropped
 */
export function loadSavedMixes(storage = globalThis.localStorage) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(MIXES_STORAGE_KEY));
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) {
    return [];
  }
  return saved
    .filter((entry) => typeof entry?.name === "string" && normalizeMixName(entry.name))
    .map((entry) => ({ name: normalizeMixName(entry.name), mix: parseMix(entry.mix) }));
}

/**
 * @param {SavedMix[]} mixes
 * @param {Storage} [storage]
 */
export function storeSavedMixes(mixes, storage = globalThis.localStorage) {
  try {
    storage.setItem(MIXES_STORAGE_KEY, JSON.stringify(mixes));
  } catch {
    // Storage can be full or blocked; the mixes then last only for this visit.
  }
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
 * @param {import("./mixer-state").Mix} mix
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
 * @param {SavedMix[]} mixes
 * @param {string} name
 * @returns {SavedMix[]}
 */
export function withoutMix(mixes, name) {
  return mixes.filter((saved) => saved.name !== name);
}
