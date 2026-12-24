import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drag, TEST_WIDTH_PX } from "../testing/mixer-page";
import { SETTLE_MS, TimerPanel } from "./TimerPanel";

const onStart = vi.fn();
const onCancel = vi.fn();

function Harness() {
  const [dragging, setDragging] = useState(null);
  const [endsAt, setEndsAt] = useState(/** @type {number | null} */ (null));
  return (
    <TimerPanel
      open
      onClose={() => {}}
      dragging={dragging}
      onDragging={setDragging}
      endsAt={endsAt}
      onStart={(minutes) => {
        onStart(minutes);
        setEndsAt(Date.now() + minutes * 60_000);
      }}
      onCancel={() => {
        onCancel();
        setEndsAt(null);
      }}
    />
  );
}

const slider = () => screen.getByRole("slider", { name: "Stop after" });

describe("TimerPanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    onStart.mockClear();
    onCancel.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts a timer in one tap, counts down, and can be cancelled", () => {
    render(<Harness />);
    expect(slider()).toHaveAttribute("aria-valuetext", "Off");

    fireEvent.click(screen.getByRole("button", { name: "Stop after 90 minutes" }));
    expect(onStart).toHaveBeenCalledWith(90);
    expect(screen.getByRole("timer")).toHaveTextContent("Stops in 1:30:00");
    expect(slider()).toHaveAttribute("aria-valuetext", "1 h 30 min");

    act(() => vi.advanceTimersByTime(61_000));
    expect(screen.getByRole("timer")).toHaveTextContent("Stops in 1:28:59");
    expect(slider()).toHaveAttribute("aria-valuetext", "1 h 29 min");

    fireEvent.click(screen.getByRole("button", { name: "Cancel timer" }));
    expect(onCancel).toHaveBeenCalled();
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("leaves a running timer alone when the slider ends up where it was", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Stop after 30 minutes" }));
    act(() => vi.advanceTimersByTime(20_000));
    fireEvent.keyDown(slider(), { key: "ArrowRight", shiftKey: true });
    expect(slider()).toHaveAttribute("aria-valuetext", "31 min");
    fireEvent.change(slider(), { target: { value: "30" } });
    act(() => vi.advanceTimersByTime(SETTLE_MS));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("sets the timer once, when the slider comes to rest", () => {
    render(<Harness />);
    for (let i = 0; i < 4; i++) fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(slider()).toHaveAttribute("aria-valuetext", "20 min");
    expect(onStart).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(SETTLE_MS));
    expect(onStart.mock.calls).toEqual([[20]]);
  });

  it("is set to the minute when a finger lifts, not on the way", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(TEST_WIDTH_PX);
    render(<Harness />);
    drag(slider().parentElement, 72, () => {
      act(() => vi.advanceTimersByTime(SETTLE_MS * 3));
      expect(onStart).not.toHaveBeenCalled();
    });
    expect(onStart.mock.calls).toEqual([[9]]); // 8 px a minute
  });

  it("turns the timer off at the slider's low end", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Stop after 15 minutes" }));
    for (let i = 0; i < 3; i++) fireEvent.keyDown(slider(), { key: "ArrowLeft" });
    act(() => vi.advanceTimersByTime(SETTLE_MS));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(slider()).toHaveAttribute("aria-valuetext", "Off");
  });
});
