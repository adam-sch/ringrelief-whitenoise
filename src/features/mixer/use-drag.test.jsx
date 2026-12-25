import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useDrag } from "./use-drag";

/** A strip where 4 px are one unit. */
function setUp({ ignores } = {}) {
  const onEnd = vi.fn();
  function Strip({ target = "one" }) {
    const [value, setValue] = useState(50);
    const drag = useDrag({
      target,
      value,
      min: 0,
      max: 100,
      pxPerUnit: () => 4,
      snap: Math.round,
      onStart: () => {},
      onMove: setValue,
      onEnd,
      ignores,
    });
    return (
      <div role="note" {...drag}>
        {value}
      </div>
    );
  }
  const { rerender, unmount } = render(<Strip />);
  const strip = screen.getByRole("note");
  /** @param {string} type @param {number} x @param {number} [y] @param {number} [time] ms */
  function send(type, x, y = 0, time = x) {
    const at = { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 };
    const event = createEvent[type](strip, at);
    Object.defineProperty(event, "timeStamp", { value: time });
    fireEvent(strip, event);
  }
  const retarget = () => rerender(<Strip target="two" />);
  return { onEnd, send, retarget, unmount, value: () => Number(strip.textContent) };
}

describe("useDrag", () => {
  it("moves by the distance dragged, without a jump, and ends on a step", () => {
    const { send, value, onEnd } = setUp();
    send("pointerDown", 200);
    expect(value()).toBe(50);
    send("pointerMove", 212); // now it is a drag
    expect(value()).toBe(50);
    send("pointerMove", 253);
    expect(value()).toBe(60.25);
    send("pointerUp", 253);
    expect(value()).toBe(60);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(50, 60);
  });

  it("leaves the value alone when touched or scrolled over", () => {
    const { send, value, onEnd } = setUp();
    send("pointerDown", 200);
    send("pointerUp", 200);
    send("pointerDown", 200);
    send("pointerMove", 204, 40);
    send("pointerMove", 260, 60);
    send("pointerUp", 260, 60);
    expect(value()).toBe(50);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("puts the value back when the browser takes over, or it was a scroll after all", () => {
    const { send, value, onEnd } = setUp();
    send("pointerDown", 200);
    send("pointerMove", 212);
    send("pointerMove", 240);
    send("pointerCancel", 240);
    expect(value()).toBe(50);

    send("pointerDown", 200);
    send("pointerMove", 212);
    send("pointerMove", 220);
    send("pointerMove", 215, 50);
    expect(value()).toBe(50);
    expect(onEnd.mock.calls).toEqual([[null], [null]]);
  });

  it("doesn't count the roll of a lifting finger", () => {
    const { send, value } = setUp();
    send("pointerDown", 200, 0, 0);
    send("pointerMove", 212, 0, 10);
    send("pointerMove", 252, 0, 100);
    send("pointerMove", 258, 0, 480);
    send("pointerUp", 258, 0, 500);
    expect(value()).toBe(60);
  });

  it("ends where it is when what it sets changes or goes away", () => {
    const { send, value, onEnd, retarget, unmount } = setUp();
    send("pointerDown", 200);
    send("pointerMove", 212);
    send("pointerMove", 252);
    retarget();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(null);
    send("pointerMove", 300);
    send("pointerUp", 300);
    expect(value()).toBe(60);
    expect(onEnd).toHaveBeenCalledOnce();

    send("pointerDown", 200);
    send("pointerMove", 212);
    unmount();
    expect(onEnd).toHaveBeenCalledTimes(2);
  });

  it("ignores a touch that was meant for something else, to its very end", () => {
    let isMoving = true;
    const { send, value, onEnd } = setUp({ ignores: () => isMoving });
    send("pointerDown", 200);
    isMoving = false;
    send("pointerMove", 212);
    send("pointerMove", 300);
    send("pointerUp", 300);
    expect(value()).toBe(50);
    expect(onEnd).not.toHaveBeenCalled();
    send("pointerDown", 200);
    send("pointerMove", 212);
    send("pointerMove", 252);
    expect(value()).toBe(60);
  });

  it("stops at the ends", () => {
    const { send, value } = setUp();
    send("pointerDown", 200);
    send("pointerMove", 212);
    send("pointerMove", 900);
    expect(value()).toBe(100);
  });
});
