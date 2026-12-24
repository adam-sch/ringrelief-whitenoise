import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyBar, shortDuration } from "./KeyBar";

/** @param {Partial<Parameters<typeof KeyBar>[0]>} [props] */
function keyBar(props) {
  return (
    <KeyBar
      playing={false}
      onTogglePlayback={() => {}}
      drift={false}
      sleepEndsAt={null}
      panel={null}
      onPanel={() => {}}
      {...props}
    />
  );
}

const key = (name) => screen.getByRole("button", { name });

afterEach(() => {
  vi.useRealTimers();
});

describe("shortDuration", () => {
  it.each([
    [0, "0m"],
    [1, "1m"],
    [59, "59m"],
    [60, "1h"],
    [90, "1h 30m"],
    [120, "2h"],
  ])("writes %i minutes as %s", (minutes, text) => {
    expect(shortDuration(minutes)).toBe(text);
  });
});

describe("KeyBar", () => {
  it("says which panel is open, and asks for the one whose key is pressed", async () => {
    const user = userEvent.setup();
    const onPanel = vi.fn();
    render(keyBar({ panel: "drift", onPanel }));

    const expanded = ["Timer", "Drift off", "Mixes", "Sounds"].map((name) =>
      key(name).getAttribute("aria-expanded"),
    );
    expect(expanded).toEqual(["false", "true", "false", "false"]);

    for (const name of ["Timer", "Drift off", "Mixes", "Sounds"]) await user.click(key(name));
    expect(onPanel.mock.calls.flat()).toEqual(["timer", "drift", "mixes", "sounds"]);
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
    const sleepEndsAt = Date.now() + 61 * 60_000;
    const { rerender } = render(keyBar({ sleepEndsAt }));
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
