/**
 * localStorage that keeps working when the browser blocks it or it is full: text that
 * can't be written is kept in memory, so it lasts for the visit. Writing still throws in
 * that case, so callers can tell the user.
 *
 * Kept text is only used while storage holds what it held when the write failed. Once
 * another tab has written, that newer text wins, so nothing stored is ever overwritten
 * by a list that didn't include it.
 *
 * @typedef {Pick<Storage, "getItem" | "setItem">} TextStorage
 *
 * @param {() => TextStorage} [getStorage] a function, because in some browsers just
 *   reading `localStorage` throws when it is blocked
 * @returns {TextStorage}
 */
export function createSafeStorage(getStorage = () => globalThis.localStorage) {
  /** @type {Map<string, { text: string, stored: string | null }>} */
  const unsaved = new Map();

  /** @param {string} key */
  function readStored(key) {
    try {
      return getStorage().getItem(key);
    } catch {
      return null;
    }
  }

  return {
    getItem(key) {
      const stored = readStored(key);
      const kept = unsaved.get(key);
      return kept && kept.stored === stored ? kept.text : stored;
    },
    setItem(key, text) {
      try {
        getStorage().setItem(key, text);
        unsaved.delete(key);
      } catch (cause) {
        unsaved.set(key, { text, stored: readStored(key) });
        throw cause;
      }
    },
  };
}

/**
 * @param {TextStorage} storage
 * @param {string} key
 * @returns {unknown} the stored JSON value; null when there is none or it doesn't parse
 */
export function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

/**
 * @param {TextStorage} storage
 * @param {string} key
 * @param {unknown} value
 * @returns {boolean} false when it could not be saved
 */
export function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
