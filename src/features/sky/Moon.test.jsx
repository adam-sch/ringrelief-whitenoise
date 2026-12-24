import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Moon, moonSet } from "./Moon";

const MINUTE = 60_000;

describe("moonSet", () => {
  it("stays up without a timer, and until the last hour", () => {
    expect(moonSet(null, 1000)).toBe(0);
    expect(moonSet(90 * MINUTE, 0)).toBe(0);
  });

  it("sets over the last hour and stays down", () => {
    expect(moonSet(60 * MINUTE, 30 * MINUTE)).toBe(0.5);
    expect(moonSet(60 * MINUTE, 60 * MINUTE)).toBe(1);
    expect(moonSet(60 * MINUTE, 70 * MINUTE)).toBe(1);
  });
});

describe("Moon", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const height = (container) => Number(container.firstChild.style.getPropertyValue("--set"));

  it("sinks as the sleep timer runs, and comes back up when it is cancelled", () => {
    const { container, rerender } = render(<Moon endsAt={null} />);
    act(() => vi.advanceTimersByTime(10 * MINUTE)); // so the time it first saw is old
    rerender(<Moon endsAt={Date.now() + 60 * MINUTE} />);
    act(() => vi.advanceTimersByTime(1));
    expect(height(container)).toBeCloseTo(0, 2);

    act(() => vi.advanceTimersByTime(45 * MINUTE));
    expect(height(container)).toBeCloseTo(0.75, 2);

    rerender(<Moon endsAt={null} />);
    expect(height(container)).toBe(0);
  });

  it("runs no timer unless the sleep timer is on", () => {
    const { rerender } = render(<Moon endsAt={null} />);
    expect(vi.getTimerCount()).toBe(0);
    rerender(<Moon endsAt={Date.now() + MINUTE} />);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    rerender(<Moon endsAt={null} />);
    expect(vi.getTimerCount()).toBe(0);
  });
});
