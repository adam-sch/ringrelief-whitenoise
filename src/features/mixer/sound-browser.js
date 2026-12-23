import { CATEGORIES, SOUNDS } from "@/data/sounds";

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
 * @param {Pick<Storage, "getItem">} [storage]
 * @returns {Stars}
 */
export function loadStars(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(STARS_STORAGE_KEY));
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      return {};
    }
    const ids = new Set(SOUNDS.map((sound) => sound.id));
    return Object.fromEntries(
      Object.entries(saved).filter(([id, value]) => ids.has(id) && typeof value === "boolean"),
    );
  } catch {
    return {};
  }
}

/**
 * @param {Stars} stars
 * @param {Pick<Storage, "setItem">} [storage]
 */
export function storeStars(stars, storage = globalThis.localStorage) {
  try {
    storage.setItem(STARS_STORAGE_KEY, JSON.stringify(stars));
  } catch {
    // Storage full or blocked: stars last for this visit only.
  }
}
