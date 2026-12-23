import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Slider } from "./Slider";

/** Slider 428 px wide: 400 px of travel between the handle's end positions, 4 px per unit. */
function renderSlider(props = {}) {
  const onChange = vi.fn();
  function Host() {
    const [value, setValue] = useState(props.value ?? 50);
    return (
      <Slider
        id="level"
        min={0}
        max={100}
        step={1}
        fineStep={0.1}
        tick={1}
        valueText={`${value}%`}
        {...props}
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  render(<Host />);
  const input = screen.getByRole("slider");
  const track = input.parentElement;
  track.getBoundingClientRect = () => ({ width: 428 });
  /** @param {number} [time] ms, when it matters how long the finger took */
  function send(type, x, y, time = 0) {
    const at = { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 };
    const event = createEvent[type](track, at);
    Object.defineProperty(event, "timeStamp", { value: time });
    fireEvent(track, event);
  }
  return {
    onChange,
    input,
    down: (x, y) => send("pointerDown", x, y),
    move: (x, y, time) => send("pointerMove", x, y, time),
    up: (time) => send("pointerUp", 0, 0, time),
    cancel: () => send("pointerCancel", 0, 0),
  };
}

describe("Slider", () => {
  /** @type {ReturnType<typeof renderSlider>} */
  let slider;

  describe("dragging", () => {
    beforeEach(() => {
      slider = renderSlider();
    });

    it("doesn't change when touched", () => {
      slider.down(20, 0);
      slider.up();
      expect(slider.onChange).not.toHaveBeenCalled();
    });

    it("moves by the distance dragged, from anywhere, without a jump", () => {
      slider.down(20, 0);
      slider.move(30, 0); // recognized as a drag here
      expect(slider.onChange).not.toHaveBeenCalled();
      slider.move(70, 0);
      expect(slider.input).toHaveValue("60");
    });

    it("gets finer when the finger moves away, and says so", () => {
      slider.down(200, 0);
      slider.move(210, 0);
      slider.move(210, 60);
      slider.move(222, 60); // 12 px at 5× finer: 0.6
      expect(slider.input).toHaveValue("50.6");
      expect(screen.getByText("5× finer")).toBeInTheDocument();
      slider.move(222, 200);
      slider.move(262, 200); // 40 px at 20× finer: 0.5
      expect(slider.input).toHaveValue("51.1");
      expect(screen.getByText("20× finer")).toBeInTheDocument();
      slider.up();
      expect(screen.queryByText(/finer/)).not.toBeInTheDocument();
    });

    it("ignores a vertical swipe", () => {
      slider.down(200, 300);
      slider.move(205, 260);
      slider.cancel();
      expect(slider.onChange).not.toHaveBeenCalled();
    });

    it("goes back when the browser takes the touch over to scroll", () => {
      slider.down(200, 0);
      slider.move(210, 0);
      slider.move(250, 0);
      expect(slider.input).toHaveValue("60");
      slider.cancel();
      expect(slider.input).toHaveValue("50");
    });

    it("stops at the ends", () => {
      slider.down(0, 0);
      slider.move(10, 0);
      slider.move(900, 0);
      expect(slider.input).toHaveValue("100");
    });
  });

  describe("holding still during a drag", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      slider = renderSlider();
      slider.down(200, 0);
    });
    afterEach(() => vi.useRealTimers());

    const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

    it("makes the rest of the drag finer, without changing the value by itself", () => {
      slider.move(210, 0);
      slider.move(250, 0);
      wait(300);
      slider.move(252, 1); // a still finger trembles
      wait(300);
      expect(screen.getByText("10× finer")).toBeInTheDocument();
      expect(slider.input).toHaveValue("61");

      slider.move(292, 0); // 40 px: 1
      expect(slider.input).toHaveValue("61.5");
      slider.up();
      expect(screen.queryByText(/finer/)).not.toBeInTheDocument();
    });

    it("doesn't happen while the finger keeps moving, or before it drags", () => {
      wait(1000);
      slider.move(210, 0);
      for (let x = 220; x <= 260; x += 10) {
        wait(500);
        slider.move(x, 0);
      }
      expect(screen.queryByText(/finer/)).not.toBeInTheDocument();
    });

    it("works again after a drag whose end never arrived", () => {
      slider.move(210, 0);
      wait(300);
      slider.down(200, 0);
      slider.move(210, 0);
      wait(400); // the first drag's wait would be over
      expect(screen.queryByText(/finer/)).not.toBeInTheDocument();
      wait(200);
      expect(screen.getByText("10× finer")).toBeInTheDocument();
    });

    it("is forgotten once the finger is lifted", () => {
      slider.move(210, 0);
      slider.up();
      wait(1000);
      expect(screen.queryByText(/finer/)).not.toBeInTheDocument();
    });
  });

  describe("lifting the finger", () => {
    beforeEach(() => {
      slider = renderSlider();
      slider.down(200, 0);
      slider.move(210, 0, 0);
      slider.move(250, 0, 100);
      expect(slider.input).toHaveValue("60");
    });

    it("doesn't count the roll of the finger", () => {
      slider.move(255, 2, 450);
      expect(slider.input).toHaveValue("61");
      slider.up(480);
      expect(slider.input).toHaveValue("60");
    });

    it("keeps where a quick drag ended", () => {
      slider.move(290, 0, 130);
      slider.up(140);
      expect(slider.input).toHaveValue("70");
    });
  });

  it("snaps in a plain drag but not in a fine one", () => {
    slider = renderSlider({ snap: (value) => (Math.abs(value - 50) <= 5 ? 50 : value) });
    slider.down(0, 0);
    slider.move(10, 0);
    slider.move(22, 0);
    expect(slider.onChange).not.toHaveBeenCalled(); // 53 snaps back to 50
    slider.move(22, 60);
    expect(slider.input).toHaveValue("53");
  });

  it("moves by a step with the arrow keys, and finely with Shift", () => {
    slider = renderSlider();
    fireEvent.keyDown(slider.input, { key: "ArrowRight" });
    expect(slider.input).toHaveValue("51");
    fireEvent.keyDown(slider.input, { key: "ArrowDown", shiftKey: true });
    expect(slider.input).toHaveValue("50.9");
  });
});
