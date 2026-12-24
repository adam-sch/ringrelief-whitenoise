/**
 * Random numbers that are the same every time for the same seed, so the server and the
 * browser draw the same sky, and a mix keeps its constellation.
 *
 * @param {string} seed
 * @returns {() => number} the next number from 0 up to 1
 */
export function createRandom(seed) {
  let state = 2166136261;
  for (const character of seed) {
    state = Math.imul(state ^ character.codePointAt(0), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
