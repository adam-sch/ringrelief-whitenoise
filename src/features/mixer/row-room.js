import { prefersStill } from "./motion";

/**
 * Room between the rows, for the themes in which a bar opens in its own row. There is only
 * ever one such room. A bar above it opens downward and the rows below make way; one taken
 * from below it opens upward, into the room that is there already. So the bar under the
 * finger never moves, the others move only at the moment one is taken, and nothing moves
 * after the finger is lifted.
 *
 * Rows are moved with a transform, set here and not by React: they stay in the page's order.
 */

/** How tall an opened bar's scale is, px. Matches `--face` in bars.css. */
export const FACE_PX = 48;
/** How long rows take to make way, ms. Matches `--duration-room` in globals.css. */
export const ROOM_MS = 620;
/** For this long after that a touch may still be meant for the old picture, ms. */
export const AFTER_MS = 250;
/** Air between an opened scale and the edge of the list, px. */
const AIR_PX = 2;

/** When each row that has moved can be touched again. @type {WeakMap<Element, number>} */
const settledAt = new WeakMap();

/**
 * A finger that comes down on a row still moving, or only just at rest, was meant for what
 * lay there before: it must not change anything. For its click, see `use-aim.js`.
 *
 * @param {Element | null} row
 */
export const isEarly = (row) => (settledAt.get(row) ?? -Infinity) > performance.now();

/** @param {Iterable<Element>} rows @param {number} ms how long they will be moving */
export function markMoving(rows, ms) {
  const until = performance.now() + (prefersStill() ? 0 : ms) + AFTER_MS;
  for (const row of rows) settledAt.set(row, until);
}

/**
 * @param {HTMLElement} box holds the rows, each marked with `data-row`
 * @param {object} options
 * @param {HTMLElement} options.view what scrolls
 * @param {boolean} options.pads whether `box` gets the height of the room at its end while
 *   one is open; false if it always has it
 */
export function createRowRoom(box, { view, pads }) {
  /** How far down each row is moved, px. @type {Map<HTMLElement, number>} */
  let moved = new Map();
  /** How far down the rows above the room are, px. */
  let base = 0;
  /** The row that is open. @type {HTMLElement | null} */
  let opened = null;
  let rising = false;
  /** What the list has at its end anyway, px. */
  const ownPadding = parseFloat(getComputedStyle(box).paddingBottom) || 0;
  let closing = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined);

  const rows = () => /** @type {HTMLElement[]} */ ([...box.querySelectorAll("[data-row]")]);
  /**
   * What stands above the rows and scrolls with them goes up with the first one, or the rows
   * would be pushed over it. On a phone on its side it stands beside them.
   */
  const above = () =>
    /** @type {HTMLElement[]} */ ([...view.querySelectorAll("[data-above-rows]")]).filter(
      (element) => getComputedStyle(element).position !== "absolute",
    );

  /** @param {number} px */
  function pad(px) {
    if (pads) box.style.paddingBottom = px ? `${px + ownPadding}px` : "";
  }

  /** How far the view can be scrolled is made enough for this, px. @param {number} top */
  function padFor(top) {
    if (!pads || view.scrollHeight - view.clientHeight >= top) return;
    const plenty = view.clientHeight + top;
    pad(plenty);
    pad(plenty - (view.scrollHeight - view.clientHeight - top));
  }

  /**
   * @param {(row: HTMLElement, index: number) => number} goal px from its own place
   * @param {boolean} [glides] false for a change that must not be seen
   */
  function place(goal, glides = true) {
    if (!glides) view.toggleAttribute("data-still", true);
    const next = new Map();
    const setOff = [];
    const goals = [
      ...above().map((element) => [element, Math.min(0, goal(element, -1))]),
      ...rows().map((row, index) => [row, goal(row, index)]),
    ];
    goals.forEach(([row, y]) => {
      next.set(row, y);
      if (y === (moved.get(row) ?? 0)) return;
      row.style.transform = y ? `translateY(${y}px)` : "";
      setOff.push(row);
    });
    moved = next;
    if (glides) {
      markMoving(setOff, ROOM_MS);
      return;
    }
    void box.offsetWidth; // so the browser takes the new places without a transition
    view.toggleAttribute("data-still", false);
  }

  function spread(glides) {
    const at = rows().indexOf(opened);
    place((_, index) => base + (index < at || (index === at && !rising) ? 0 : FACE_PX), glides);
  }

  return {
    /** @param {HTMLElement} row of this box @returns {boolean} whether it opens upward */
    open(row) {
      if (row === opened) return rising;
      clearTimeout(closing);
      const from = moved.get(row) ?? 0;
      const seen = view.getBoundingClientRect();
      const bar = row.getBoundingClientRect();
      // In a very low window the page scrolls and not the list (plain.css): it just gets longer.
      const growsWithPage = pads && getComputedStyle(view).overflowY === "visible";
      const fitsBelow = growsWithPage || bar.bottom + FACE_PX <= seen.bottom - AIR_PX;
      const fitsAbove = bar.top - FACE_PX >= seen.top - AIR_PX;
      const isBelowRoom = opened !== null && from - base > FACE_PX / 2;
      rising = isBelowRoom ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove;
      let nextBase = rising ? from - FACE_PX : from;
      pad(nextBase + FACE_PX);
      if (nextBase !== 0 && !growsWithPage) {
        // The same picture, told by the scroll position: then nothing is out of reach. A list
        // that is too short to scroll gets the height for it.
        const before = view.scrollTop;
        padFor(before - nextBase);
        view.scrollTop = before - nextBase;
        const scrolled = view.scrollTop - before;
        if (scrolled !== 0) {
          const now = moved;
          place((other) => (now.get(other) ?? 0) + scrolled, false);
          nextBase += scrolled;
        }
      }
      base = nextBase;
      opened = row;
      spread(true);
      return rising;
    },

    /**
     * Closes the room, unless another row has taken it over. The rows come back, without a
     * jump at the end of a long list.
     *
     * @param {HTMLElement} row
     */
    close(row) {
      if (opened !== row) return;
      opened = null;
      const padding = pads ? (parseFloat(box.style.paddingBottom) || ownPadding) - ownPadding : 0;
      const end = Math.max(0, view.scrollHeight - padding - view.clientHeight);
      const over = pads ? Math.max(0, view.scrollTop - end) : 0;
      base = over;
      place(() => over);
      clearTimeout(closing);
      closing = setTimeout(
        () => {
          base = 0;
          pad(0);
          place(() => 0, false);
        },
        prefersStill() ? 0 : ROOM_MS + 40,
      );
    },

    /** The rows are other ones now: those that are new find their place at once. */
    refresh() {
      if (opened && box.contains(opened)) spread(false);
    },
  };
}

/** @type {WeakMap<Element, ReturnType<typeof createRowRoom>>} */
const rooms = new WeakMap();

/** The last time each row was opened. @type {WeakMap<Element, object>} */
const openings = new WeakMap();

/** @param {Element} row @returns {ReturnType<typeof createRowRoom> | null} */
function roomOf(row) {
  /** @type {HTMLElement | null} */
  const box = row.closest("[data-room]");
  if (!box) return null;
  if (!rooms.has(box)) {
    const view = /** @type {HTMLElement} */ (box.closest("[data-scrolls]") ?? box);
    rooms.set(box, createRowRoom(box, { view, pads: box.dataset.room === "list" }));
  }
  return rooms.get(box);
}

/**
 * Opens a row, in the list marked with `data-room` that it is in: "list" for one that gets
 * the height it needs at its end, "sheet" for one that always has it. A row that is in none,
 * the master volume at the foot, always opens upward, so that the keys below it stay.
 *
 * @param {HTMLElement} row
 * @returns {() => void} closes it again
 */
export function openRow(row) {
  const room = roomOf(row);
  const rises = room === null || room.open(row);
  row.toggleAttribute("data-rising", rises);
  const opening = {};
  openings.set(row, opening);
  // A moment later, because the row that is taken next may be about to use the same room; and
  // only if this one hasn't been opened again meanwhile, as React does in development.
  return () =>
    queueMicrotask(() => {
      if (openings.get(row) === opening) room?.close(row);
    });
}

/** Call when a list has other rows than before. @param {Element} box */
export const refreshRows = (box) => rooms.get(box)?.refresh();
