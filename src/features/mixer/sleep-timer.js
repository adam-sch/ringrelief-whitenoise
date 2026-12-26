import { createSafeStorage, readJson, writeJson } from "./safe-storage";

/**
 * The sleep timer: it runs while the sound plays, and is held while it is paused, so a pause
 * in the night doesn't leave the sound on until morning. Like the volume cap it belongs to the
 * device, not to a mix.
 *
 * @typedef {{ endsAt: number } | { left: number, heldAt: number }} SleepTimer running, with a
 *   Date.now() timestamp; or held, with the milliseconds left and since when
 */

export const SLEEP_TIMER_KEY = "ringrelief:sleep-timer:v1";

/** A timer held this long belongs to another night: the next one shouldn't end early for it. */
export const HELD_FOR_MS = 4 * 60 * 60_000;

/** With less than this there is nothing left to hold. */
const LEAST_MS = 1000;

/** @param {SleepTimer | null} timer @returns {number | null} null unless it runs */
export const endOf = (timer) => (timer && "endsAt" in timer ? timer.endsAt : null);

/** @param {SleepTimer | null} timer @param {number} now @returns {number} ms; 0 when off */
export function timeLeft(timer, now) {
  if (!timer) return 0;
  return "endsAt" in timer ? Math.max(0, timer.endsAt - now) : timer.left;
}

/** @param {SleepTimer | null} timer @param {number} now @returns {SleepTimer | null} */
export function held(timer, now) {
  if (!timer || !("endsAt" in timer)) return timer;
  const left = timeLeft(timer, now);
  return left < LEAST_MS ? null : { left, heldAt: now };
}

/** @param {SleepTimer | null} timer @param {number} now @returns {SleepTimer | null} */
export function running(timer, now) {
  if (!timer) return null;
  if ("endsAt" in timer) return timer.endsAt <= now ? null : timer;
  return now - timer.heldAt >= HELD_FOR_MS ? null : { endsAt: now + timer.left };
}

/**
 * The timer of the last visit, held: nothing plays yet.
 *
 * @param {import("./safe-storage").TextStorage} [storage]
 * @param {number} [now]
 * @returns {SleepTimer | null}
 */
export function loadSleepTimer(storage = createSafeStorage(), now = Date.now()) {
  const saved = readJson(storage, SLEEP_TIMER_KEY);
  if (Number.isFinite(saved?.endsAt)) return held({ endsAt: saved.endsAt }, now);
  if (!(saved?.left > 0) || !Number.isFinite(saved.left) || !Number.isFinite(saved.heldAt)) {
    return null;
  }
  const { left, heldAt } = saved;
  return running({ left, heldAt }, now) && { left, heldAt };
}

/**
 * @param {SleepTimer | null} timer
 * @param {import("./safe-storage").TextStorage} [storage]
 */
export function storeSleepTimer(timer, storage = createSafeStorage()) {
  // Off is what nothing stored means: a visit without a timer writes nothing.
  if (timer === null && readJson(storage, SLEEP_TIMER_KEY) === null) return;
  // Not null: another kind of value counts as damage, and the old one would be set aside.
  writeJson(storage, SLEEP_TIMER_KEY, timer ?? {});
}
