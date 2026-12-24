import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePresence } from "./use-presence";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("keeps what left for a moment, in its place", () => {
  const { result, rerender } = renderHook(({ ids }) => usePresence(ids, ["a", "b", "c"], 600), {
    initialProps: { ids: ["a", "c"] },
  });
  rerender({ ids: ["b", "c"] });
  expect(result.current).toEqual([
    { id: "a", leaving: true },
    { id: "b", leaving: false },
    { id: "c", leaving: false },
  ]);
  act(() => vi.advanceTimersByTime(600));
  expect(result.current.map(({ id }) => id)).toEqual(["b", "c"]);
});

it("takes back what returns before it is gone", () => {
  const { result, rerender } = renderHook(({ ids }) => usePresence(ids, ["a", "b"], 600), {
    initialProps: { ids: ["a", "b"] },
  });
  rerender({ ids: ["b"] });
  act(() => vi.advanceTimersByTime(300));
  rerender({ ids: ["a", "b"] });
  act(() => vi.advanceTimersByTime(600));
  expect(result.current).toEqual([
    { id: "a", leaving: false },
    { id: "b", leaving: false },
  ]);
});
