import { createSafeStorage, readJson, writeJson } from "./safe-storage";

/**
 * The volume cap belongs to this device (its speaker, its headphones), so it has its own
 * key and is never part of a mix or a share link.
 */
export const VOLUME_CAP_KEY = "ringrelief:volume-cap:v1";

/**
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {number | null} the highest master volume allowed (above 0, up to 1), or null
 *   when there is no cap
 */
export function loadVolumeCap(storage = createSafeStorage()) {
  const saved = readJson(storage, VOLUME_CAP_KEY);
  return Number.isFinite(saved) && saved > 0 && saved <= 1 ? saved : null;
}

/**
 * @param {number | null} cap null removes it
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {boolean} false when it could not be saved; it then lasts only for this visit
 */
export function storeVolumeCap(cap, storage = createSafeStorage()) {
  return writeJson(storage, VOLUME_CAP_KEY, cap ?? 0); // 0 stands for no cap
}
