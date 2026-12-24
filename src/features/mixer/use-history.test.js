import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useHistory } from "./use-history";

describe("useHistory", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setUp = () =>
    renderHook(({ epoch }) => useHistory(epoch), { initialProps: { epoch: 0 } }).result;

  it("goes back and forward, for each value on its own", () => {
    const history = setUp();
    act(() => history.current.record("rain:level", 10));
    act(() => history.current.record("rain:level", 20));
    act(() => history.current.record("tone:level", 5));

    let value;
    act(() => (value = history.current.undo("rain:level", 30)));
    expect(value).toBe(20);
    act(() => (value = history.current.undo("rain:level", 20)));
    expect(value).toBe(10);
    act(() => (value = history.current.redo("rain:level", 10)));
    expect(value).toBe(20);
    expect(history.current.stepsOf("tone:level")).toEqual({ past: [5], future: [] });
  });

  it("forgets the way forward after a new change", () => {
    const history = setUp();
    act(() => history.current.record("a", 1));
    act(() => void history.current.undo("a", 2));
    act(() => history.current.record("a", 1));
    expect(history.current.stepsOf("a")).toEqual({ past: [1], future: [] });
  });

  it("counts a run of key presses as one change", () => {
    const history = setUp();
    act(() => history.current.recordPress("a", 1));
    act(() => history.current.recordPress("a", 2));
    vi.advanceTimersByTime(2000);
    act(() => history.current.recordPress("a", 3));
    expect(history.current.stepsOf("a").past).toEqual([1, 3]);
  });

  it("forgets everything when another mix is loaded", () => {
    const { result, rerender } = renderHook(({ epoch }) => useHistory(epoch), {
      initialProps: { epoch: 0 },
    });
    act(() => result.current.record("a", 1));
    rerender({ epoch: 1 });
    expect(result.current.stepsOf("a").past).toEqual([]);
  });
});
