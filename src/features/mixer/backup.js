import { isMixData } from "./mixer-storage";
import { parseSavedMixes, withMix } from "./saved-mixes";
import { parseStars } from "./sound-browser";

const APP = "ringrelief";

/** Bump the version if the file's shape changes incompatibly. */
export const BACKUP_VERSION = 1;

/**
 * Everything the app keeps in the browser, as one file.
 *
 * @typedef {object} Backup
 * @property {unknown} mixer the current mix
 * @property {import("./saved-mixes").SavedMix[]} mixes
 * @property {import("./sound-browser").Stars} stars
 */

/**
 * @param {Backup} data
 * @returns {string} the text of a backup file
 */
export function createBackup({ mixer, mixes, stars }) {
  return JSON.stringify({ app: APP, version: BACKUP_VERSION, mixer, mixes, stars }, null, 2);
}

/** @param {Date} [now] */
export function backupFileName(now = new Date()) {
  const pad = (/** @type {number} */ part) => String(part).padStart(2, "0");
  return `ringrelief-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/**
 * Reads a backup file. Saved mixes that are damaged are left out, so they can't replace
 * good ones.
 *
 * @param {string} text
 * @returns {Backup & { skipped: number }} `skipped` counts the mixes left out
 * @throws {Error} with a message for the user when the file isn't a usable backup
 */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (data?.app !== APP) {
    throw new Error("This file is not a ringrelief backup.");
  }
  if (data.version > BACKUP_VERSION) {
    throw new Error("This backup is from a newer version of ringrelief.");
  }
  const { mixer, mixes, stars } = data;
  if (
    data.version !== BACKUP_VERSION ||
    !isMixData(mixer) ||
    !Array.isArray(mixes) ||
    !stars ||
    typeof stars !== "object"
  ) {
    throw new Error("This backup is damaged.");
  }
  const usable = parseSavedMixes(mixes).filter((entry) => isMixData(entry.mix));
  return {
    mixer,
    mixes: usable,
    stars: parseStars(stars),
    skipped: mixes.length - usable.length,
  };
}

/**
 * Adds restored mixes to a list. A restored mix replaces one with the same name.
 *
 * @param {import("./saved-mixes").SavedMix[]} mixes
 * @param {import("./saved-mixes").SavedMix[]} restored
 * @returns {{ mixes: import("./saved-mixes").SavedMix[], added: number, replaced: number }}
 */
export function mergeMixes(mixes, restored) {
  const merged = restored.reduce((list, entry) => withMix(list, entry.name, entry.mix), mixes);
  const added = merged.length - mixes.length;
  return { mixes: merged, added, replaced: restored.length - added };
}
