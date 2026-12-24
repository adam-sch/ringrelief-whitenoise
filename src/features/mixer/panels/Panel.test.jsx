import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Panel } from "./Panel";

function Harness() {
  const [open, setOpen] = useState(/** @type {string | null} */ (null));
  const close = () => setOpen(null);
  return (
    <>
      <button onClick={() => setOpen("one")}>Open one</button>
      <button onClick={() => setOpen("two")}>Open two</button>
      <Panel open={open === "one"} title="One" onClose={close}>
        <p>First contents</p>
      </Panel>
      <Panel open={open === "two"} title="Two" onClose={close}>
        <p>Second contents</p>
      </Panel>
    </>
  );
}

const openButton = (name) => screen.getByRole("button", { name });

describe("Panel", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is out of reach until opened, and takes its contents away after it has left", () => {
    vi.useFakeTimers();
    render(<Harness />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("First contents")).toBeNull();

    fireEvent.click(openButton("Open one"));
    const panel = screen.getByRole("dialog", { name: "One" });
    expect(panel).toHaveTextContent("First contents");
    expect(panel).not.toHaveAttribute("inert");

    fireEvent.click(screen.getByRole("button", { name: "Back to Mix" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(panel).toHaveAttribute("inert");
    expect(screen.getByText("First contents")).toBeInTheDocument(); // still easing out
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText("First contents")).toBeNull();
  });

  it("takes the focus to its heading and gives it back to the opener", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(openButton("Open one"));
    expect(screen.getByRole("heading", { name: "One" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(openButton("Open one")).toHaveFocus();
  });

  it("leaves the focus with the panel that replaces it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(openButton("Open one"));
    await user.click(openButton("Open two"));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Two");
    expect(screen.getByRole("heading", { name: "Two" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(openButton("Open two")).toHaveFocus();
  });

  it("closes on the browser's own close request, such as Back on Android", () => {
    const watchers = [];
    vi.stubGlobal(
      "CloseWatcher",
      class {
        destroy = vi.fn();
        constructor() {
          watchers.push(this);
        }
      },
    );
    render(<Harness />);
    expect(watchers).toHaveLength(0);
    fireEvent.click(openButton("Open one"));
    act(() => watchers[0].onclose());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(watchers[0].destroy).toHaveBeenCalled();
  });
});
