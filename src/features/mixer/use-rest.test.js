import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REST_AFTER_MS, useRest } from "./use-rest";

const root = document.documentElement;
const isResting = () => "resting" in root.dataset;
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useRest", () => {
  it("rests only while playing, once nobody has touched the page for a while", () => {
    const { rerender } = renderHook(useRest, { initialProps: false });
    wait(REST_AFTER_MS * 2);
    expect(root).not.toHaveAttribute("data-playing");
    expect(isResting()).toBe(false);

    rerender(true);
    expect(root).toHaveAttribute("data-playing");
    wait(REST_AFTER_MS - 1);
    expect(isResting()).toBe(false);
    wait(1);
    expect(isResting()).toBe(true);
  });

  it.each(["pointerDown", "pointerMove", "keyDown"])("is woken by %s, and rests again", (type) => {
    renderHook(() => useRest(true));
    wait(REST_AFTER_MS);

    fireEvent[type](document.body);
    expect(isResting()).toBe(false);
    wait(REST_AFTER_MS - 1);
    expect(isResting()).toBe(false);
    wait(1);
    expect(isResting()).toBe(true);
  });

  it("wakes when playing stops, and when the mixer goes away", () => {
    const { rerender, unmount } = renderHook(useRest, { initialProps: true });
    wait(REST_AFTER_MS);
    rerender(false);
    expect(isResting()).toBe(false);
    expect(root).not.toHaveAttribute("data-playing");

    rerender(true);
    wait(REST_AFTER_MS);
    unmount();
    expect(isResting()).toBe(false);
    expect(root).not.toHaveAttribute("data-playing");
    wait(REST_AFTER_MS * 2);
    expect(isResting()).toBe(false);
  });
});
