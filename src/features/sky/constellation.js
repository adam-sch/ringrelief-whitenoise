import { createRandom } from "./random";

/** Stars keep this far from the edges of the 100 × 100 picture. */
const MARGIN = 11;

/** How often stars that are too close move apart; more changes nothing visible. */
const ROUNDS = 60;

/**
 * @typedef {{ id: string, x: number, y: number }} Star
 *
 * Where each sound's star is. Each sound has its own place in the sky; stars that would
 * crowd each other move apart. The order of the sounds makes no difference.
 *
 * @param {readonly string[]} ids
 * @returns {Star[]}
 */
export function placeStars(ids) {
  const stars = [...ids].sort().map((id) => {
    const random = createRandom(id);
    return {
      id,
      x: MARGIN + random() * (100 - 2 * MARGIN),
      y: MARGIN + random() * (100 - 2 * MARGIN),
    };
  });
  if (stars.length === 1) return [{ ...stars[0], x: 50, y: 50 }];

  const apart = 66 / Math.sqrt(stars.length);
  const inside = (value) => Math.min(100 - MARGIN, Math.max(MARGIN, value));
  for (let round = 0; round < ROUNDS; round++) {
    for (const [index, a] of stars.entries()) {
      for (const b of stars.slice(index + 1)) {
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= apart) continue;
        const push = (apart - distance) / distance / 4;
        a.x = inside(a.x - dx * push);
        a.y = inside(a.y - dy * push);
        b.x = inside(b.x + dx * push);
        b.y = inside(b.y + dy * push);
      }
    }
  }
  return stars;
}

/**
 * The shortest set of lines that joins every star (Prim's algorithm), which is close to
 * how people draw constellations.
 *
 * @param {readonly Star[]} stars
 * @returns {[Star, Star][]}
 */
export function joinStars(stars) {
  const joined = stars.slice(0, 1);
  const loose = stars.slice(1);
  const lines = [];
  while (loose.length > 0) {
    let best = { distance: Infinity, from: joined[0], index: 0 };
    for (const from of joined) {
      for (const [index, to] of loose.entries()) {
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        if (distance < best.distance) best = { distance, from, index };
      }
    }
    const [next] = loose.splice(best.index, 1);
    lines.push([best.from, next]);
    joined.push(next);
  }
  return lines;
}
