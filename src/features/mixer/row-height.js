/** A row's name and thread need this much, and look lost in more than the most, px. */
const LEAST = 72;
const MOST = 108;

/** How much of the next row shows when there are more than fit: enough to see it's there. */
const PEEK = 0.45;

/**
 * Every sound gets an equal share of the picture. When the shares get too small the picture
 * scrolls, and the last row in sight is cut through, which says that there is more.
 *
 * @param {number} count at least 1
 * @param {number} room px
 * @returns {number} px
 */
export function rowHeight(count, room) {
  if (count * LEAST <= room) return Math.min(MOST, room / count);
  const whole = Math.max(1, Math.floor(room / LEAST - PEEK));
  return room / (whole + PEEK);
}
