import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyBar } from "./KeyBar";

/** @param {Partial<Parameters<typeof KeyBar>[0]>} [props] */
function keyBar(props) {
  return (
    <KeyBar
      playing={false}
      onTogglePlayback={() => {}}
      drift={false}
      sleepTimer={null}
      mixName={null}
      open={null}
      onOpen={() => {}}
      {...props}
    />
  );
}

const key = (name) => screen.getByRole("button", { name });

afterEach(() => {
  vi.useRealTimers();
});

describe("KeyBar", () => {
  it("opens a sheet with each key, and says which one is open", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const { rerender } = render(keyBar({ onOpen }));
    for (const name of ["Timer", "Drift off", "Mixes", "Add"]) await user.click(key(name));
    expect(onOpen.mock.calls.flat()).toEqual(["timer", "drift", "mixes", "sounds"]);

    rerender(keyBar({ open: "drift" }));
    expect(key("Drift off")).toHaveAttribute("aria-expanded", "true");
    expect(key("Timer")).toHaveAttribute("aria-expanded", "false");
  });

  it("shows the name of the mix that is loaded", () => {
    render(keyBar({ mixName: "Bedtime" }));
    expect(key("Mixes, Bedtime is loaded")).toHaveTextContent("Bedtime");
  });

  it("names what pressing play will do, and whether the drift is on", async () => {
    const user = userEvent.setup();
    const onTogglePlayback = vi.fn();
    const { rerender } = render(keyBar({ onTogglePlayback }));
    await user.click(key("Play"));
    expect(onTogglePlayback).toHaveBeenCalledOnce();

    rerender(keyBar({ playing: true, drift: true }));
    expect(key("Pause")).toBeInTheDocument();
    expect(key("Drift on")).toBeInTheDocument();
  });

  it("counts the sleep timer down", () => {
    vi.useFakeTimers();
    const sleepTimer = { endsAt: Date.now() + 61 * 60_000 };
    const { rerender } = render(keyBar({ sleepTimer }));
    expect(key(/^Timer/)).toHaveTextContent("Timer, 1h 1m left");

    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(key(/^Timer/)).toHaveTextContent("Timer, 59m left");

    // Never below zero, should the timer end a little late.
    act(() => vi.advanceTimersByTime(70 * 60_000));
    expect(key(/^Timer/)).toHaveTextContent("Timer, 0m left");

    rerender(keyBar());
    expect(key("Timer")).toBeInTheDocument();
  });
});
