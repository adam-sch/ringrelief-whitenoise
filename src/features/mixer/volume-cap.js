/**
 * The volume cap belongs to this device (its speaker, its headphones), so it has its own
 * key and is never part of a mix or a share link.
 */
export const VOLUME_CAP_KEY = "ringrelief:volume-cap:v1";

/**
 * @param {Storage} [storage]
 * @returns {number | null} the highest master volume allowed (above 0, up to 1), or null
 *   when there is no cap
 */
export function loadVolumeCap(storage = globalThis.localStorage) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(VOLUME_CAP_KEY));
  } catch {
    return null;
  }
  return Number.isFinite(saved) && saved > 0 && saved <= 1 ? saved : null;
}

/**
 * @param {number | null} cap null removes it
 * @param {Storage} [storage]
 */
export function storeVolumeCap(cap, storage = globalThis.localStorage) {
  try {
    if (cap === null) {
      storage.removeItem(VOLUME_CAP_KEY);
    } else {
      storage.setItem(VOLUME_CAP_KEY, JSON.stringify(cap));
    }
  } catch {
    // Storage can be full or blocked; the cap then lasts only for this visit.
  }
}
