import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AFTER_MS, FACE_PX, isEarly, openRow, refreshRows, ROOM_MS } from "./row-room";

const ROW_PX = 60;
const VIEW_PX = 300;

/** A list of rows in a view that scrolls; jsdom has no layout, so this stands in for it. */
function setUp(count) {
  document.body.innerHTML = `<div data-scrolls style="overflow-y: auto"><ul data-room="list">${"<li data-row></li>".repeat(count)}</ul></div>`;
  const view = /** @type {HTMLElement} */ (document.querySelector("[data-scrolls]"));
  const box = /** @type {HTMLElement} */ (view.firstElementChild);
  const rows = /** @type {HTMLElement[]} */ ([...box.children]);
  const height = () => count * ROW_PX + (parseFloat(box.style.paddingBottom) || 0);
  let top = 0;
  Object.defineProperties(view, {
    clientHeight: { get: () => VIEW_PX },
    scrollHeight: { get: () => Math.max(VIEW_PX, height()) },
    scrollTop: {
      get: () => Math.min(top, Math.max(0, height() - VIEW_PX)),
      set: (value) => (top = Math.max(0, Math.min(value, Math.max(0, height() - VIEW_PX)))),
    },
  });
  view.getBoundingClientRect = () => /** @type {DOMRect} */ ({ top: 0, bottom: VIEW_PX });
  const moved = (row) => Number(/translateY\((-?[\d.]+)px\)/.exec(row.style.transform)?.[1] ?? 0);
  rows.forEach((row, index) => {
    row.getBoundingClientRect = () => {
      const y = index * ROW_PX - view.scrollTop + moved(row);
      return /** @type {DOMRect} */ ({ top: y, bottom: y + ROW_PX });
    };
  });
  return {
    view,
    box,
    rows,
    shifts: () => rows.map(moved),
    /** Where each row is seen. */
    seen: () => rows.map((row) => row.getBoundingClientRect().top),
  };
}

describe("the room between the rows", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens below the bar that is taken, and closes again", async () => {
    const { rows, shifts } = setUp(4);
    const close = openRow(rows[1]);
    expect(shifts()).toEqual([0, 0, FACE_PX, FACE_PX]);
    expect(rows[1]).not.toHaveAttribute("data-rising");
    close();
    await Promise.resolve();
    expect(shifts()).toEqual([0, 0, 0, 0]);
  });

  it("is used by the next bar, which never moves from under the finger", async () => {
    const { rows, shifts, seen } = setUp(4);
    const close = openRow(rows[1]);
    const before = seen()[3];
    close();
    openRow(rows[3]);
    await Promise.resolve();
    expect(seen()[3]).toBe(before);
    expect(rows[3]).toHaveAttribute("data-rising");
    // The one between them has gone up; there is still only one room.
    expect(shifts()).toEqual([0, 0, 0, FACE_PX]);

    openRow(rows[0]);
    expect(rows[0]).not.toHaveAttribute("data-rising");
    expect(shifts()).toEqual([0, FACE_PX, FACE_PX, FACE_PX]);
  });

  it("opens upward at the lower edge, without hiding what is at the top", () => {
    const { rows, seen, view } = setUp(9);
    const before = seen()[4];
    openRow(rows[4]);
    expect(rows[4]).toHaveAttribute("data-rising");
    expect(seen()[4]).toBe(before);
    expect(seen()[3]).toBe(3 * ROW_PX - FACE_PX);
    // The rows went up by scrolling, so the first can be reached.
    expect(view.scrollTop).toBe(FACE_PX);
  });

  it("pushes no row over what stands above a list that is too short to scroll", async () => {
    vi.stubGlobal("getComputedStyle", () => ({
      position: "static",
      paddingBottom: "",
      overflowY: "auto",
    }));
    const { rows, seen, view, box } = setUp(5);
    const head = document.createElement("header");
    head.dataset.aboveRows = "";
    view.prepend(head);
    const close = openRow(rows[4]);
    expect(rows[4]).toHaveAttribute("data-rising");
    expect(seen()).toEqual([0, 1, 2, 3, 4 + FACE_PX / ROW_PX].map((i) => i * ROW_PX - FACE_PX));
    expect(view.scrollTop).toBe(FACE_PX);
    expect(head.style.transform).toBe("");

    // Closing takes it back, and nothing of it is left.
    close();
    await Promise.resolve();
    expect(head.style.transform).toBe("");
    vi.advanceTimersByTime(ROOM_MS + 100);
    expect([view.scrollTop, box.style.paddingBottom]).toEqual([0, ""]);
    expect(seen()).toEqual([0, 1, 2, 3, 4].map((i) => i * ROW_PX));
  });

  it("stays open when the same bar is taken again in the same moment", async () => {
    const { rows, shifts } = setUp(3);
    const close = openRow(rows[0]);
    close();
    openRow(rows[0]);
    await Promise.resolve();
    expect(shifts()).toEqual([0, FACE_PX, FACE_PX]);
  });

  it("lets a row that moves be touched only once it has come to rest", () => {
    const { rows } = setUp(3);
    openRow(rows[1]);
    expect(isEarly(rows[0])).toBe(false);
    expect(isEarly(rows[1])).toBe(false);
    expect(isEarly(rows[2])).toBe(true);
    vi.advanceTimersByTime(ROOM_MS + AFTER_MS - 10);
    expect(isEarly(rows[2])).toBe(true);
    vi.advanceTimersByTime(20);
    expect(isEarly(rows[2])).toBe(false);
  });

  it("gives a row that has just come the place it belongs", () => {
    const { rows, box } = setUp(3);
    openRow(rows[0]);
    const row = document.createElement("li");
    row.dataset.row = "";
    box.append(row);
    refreshRows(box);
    expect(row.style.transform).toBe(`translateY(${FACE_PX}px)`);
  });

  it("makes the master volume, which is in no list, open upward", () => {
    document.body.innerHTML = "<div data-row></div>";
    const row = /** @type {HTMLElement} */ (document.body.firstElementChild);
    openRow(row);
    expect(row).toHaveAttribute("data-rising");
    expect(row.style.transform).toBe("");
  });
});
