import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DOUBLE_TAP_MS, useDoubleTaps } from "./use-double-taps";

let time = 1000;

/** @param {Element} element @param {object} [options] */
function tap(element, { after = 1000, x = 100, pointerType = "touch" } = {}) {
  time += after;
  const click = new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x });
  Object.defineProperties(click, {
    timeStamp: { value: time },
    pointerType: { value: pointerType },
  });
  fireEvent(element, click);
}

function setUp() {
  const onUndo = vi.fn();
  const onRedo = vi.fn();
  const onPower = vi.fn();
  function Page() {
    useDoubleTaps();
    return (
      <>
        <button onClick={onUndo}>Undo</button>
        <button onClick={onRedo}>Redo</button>
        <button onClick={onPower} data-once="">
          Turn on
        </button>
      </>
    );
  }
  render(<Page />);
  const [undo, redo, power] = screen.getAllByRole("button");
  return { undo, redo, power, onUndo, onRedo, onPower };
}

describe("useDoubleTaps", () => {
  it("stops the second tap from hitting what has come under the finger", () => {
    const { undo, redo, onRedo } = setUp();
    tap(undo);
    tap(redo, { after: 150 });
    tap(redo, { after: 300 });
    expect(onRedo).not.toHaveBeenCalled();
    tap(redo, { after: DOUBLE_TAP_MS + 1 });
    expect(onRedo).toHaveBeenCalledOnce();
  });

  it("lets through a tap elsewhere, a second one on the same button, and a mouse", () => {
    const { undo, redo, onUndo, onRedo } = setUp();
    tap(undo);
    tap(undo, { after: 150 });
    expect(onUndo).toHaveBeenCalledTimes(2);
    tap(redo, { after: 150, x: 200 });
    tap(undo, { after: 150, x: 200, pointerType: "mouse" });
    expect(onRedo).toHaveBeenCalledOnce();
    expect(onUndo).toHaveBeenCalledTimes(3);
  });

  it("takes a button that means the opposite after a tap only once", () => {
    const { power, onPower } = setUp();
    tap(power);
    tap(power, { after: 150 });
    expect(onPower).toHaveBeenCalledOnce();
  });
});
