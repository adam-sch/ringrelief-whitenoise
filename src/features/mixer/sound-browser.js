import { CATEGORIES, SOUNDS } from "@/data/sounds";
import { createSafeStorage, readJson, writeJson } from "./safe-storage";

/** A category with at most this many sounds shows all of them on the main screen. */
export const MAIN_SCREEN_LIMIT = 4;

export const STARS_STORAGE_KEY = "ringrelief:stars:v1";

/**
 * Stars are per-device choices of which sounds the main screen shows. A sound's entry
 * overrides its default (curated `top`, or every sound of a small category): `true`
 * shows it, `false` hides it. Sounds without an entry follow the default.
 *
 * @typedef {Record<string, boolean>} Stars
 */

/** @typedef {import("@/data/sounds").Sound} Sound */
/** @typedef {(typeof CATEGORIES)[number]} Category */

/**
 * @param {string} categoryId
 * @param {readonly Sound[]} [sounds]
 * @returns {Sound[]}
 */
export function soundsIn(categoryId, sounds = SOUNDS) {
  return sounds.filter((sound) => sound.category === categoryId);
}

/**
 * Categories that have at least one sound, in display order.
 *
 * @param {readonly Sound[]} [sounds]
 * @returns {Category[]}
 */
export function categoriesWithSounds(sounds = SOUNDS) {
  return CATEGORIES.filter((category) => sounds.some((sound) => sound.category === category.id));
}

/**
 * Whether the main screen shows the sound when it is off.
 *
 * @param {Sound} sound
 * @param {Stars} stars
 * @param {readonly Sound[]} [sounds]
 * @returns {boolean}
 */
export function isStarred(sound, stars, sounds = SOUNDS) {
  if (Object.hasOwn(stars, sound.id)) {
    return stars[sound.id];
  }
  return soundsIn(sound.category, sounds).length <= MAIN_SCREEN_LIMIT || sound.top === true;
}

/**
 * What a category shows on the main screen: its starred sounds, then any other sound
 * that is on (so everything playing is visible), in catalog order.
 *
 * @param {string} categoryId
 * @param {Stars} stars
 * @param {(id: string) => boolean} isOn
 * @param {readonly Sound[]} [sounds]
 * @returns {{ shown: Sound[], hidden: number }}
 */
export function mainScreenSounds(categoryId, stars, isOn, sounds = SOUNDS) {
  const all = soundsIn(categoryId, sounds);
  const shown = all.filter((sound) => isStarred(sound, stars, sounds) || isOn(sound.id));
  return { shown, hidden: all.length - shown.length };
}

/**
 * Sounds matching a search, in catalog order. Matches the label, the recording's
 * original title and author, and the category's name, ignoring case and accents.
 *
 * @param {string} query
 * @param {string | null} categoryId limit to one category, or `null` for all
 * @param {readonly Sound[]} [sounds]
 * @returns {Sound[]}
 */
export function searchSounds(query, categoryId, sounds = SOUNDS) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return sounds.filter((sound) => {
    if (categoryId && sound.category !== categoryId) {
      return false;
    }
    const category = CATEGORIES.find((c) => c.id === sound.category);
    const text = fold(
      [
        sound.label,
        category?.label,
        sound.kind === "recording" ? sound.credit.title : "",
        sound.kind === "recording" ? sound.credit.author : "",
      ].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** @param {string} text */
function fold(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * @param {unknown} saved
 * @returns {Stars} entries that aren't true or false are dropped. Stars of sounds this
 *   version doesn't know are kept, so writing the stars again doesn't lose them.
 */
export function parseStars(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(saved).filter(([, starred]) => typeof starred === "boolean"),
  );
}

/**
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {Stars}
 */
export function loadStars(storage = createSafeStorage()) {
  return parseStars(readJson(storage, STARS_STORAGE_KEY));
}

/**
 * Changes the stored stars. They are read again first, so a star another tab set since
 * this one last looked is kept.
 *
 * @param {(stars: Stars) => Stars} change
 * @param {import("./safe-storage").TextStorage} [storage]
 * @returns {{ stars: Stars, saved: boolean }} the new stars, and whether they were saved
 */
export function updateStars(change, storage = createSafeStorage()) {
  const stars = change(loadStars(storage));
  return { stars, saved: writeJson(storage, STARS_STORAGE_KEY, stars) };
}

/**
 * @param {Stars} stars
 * @param {Sound} sound
 * @param {boolean} starred
 * @returns {Stars}
 */
export function withStar(stars, sound, starred) {
  const next = { ...stars };
  if (starred === isStarred(sound, {})) {
    delete next[sound.id]; // back to the default: nothing to remember
  } else {
    next[sound.id] = starred;
  }
  return next;
}
