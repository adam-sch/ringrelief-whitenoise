import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LET_GO_AFTER_MS, useLetGo } from "./use-let-go";

const onLetGo = vi.fn();

function Harness({ held }) {
  useLetGo(held, onLetGo);
  return (
    <div data-open="">
      <input aria-label="fine" />
    </div>
  );
}

describe("useLetGo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    onLetGo.mockClear();
  });
  afterEach(() => vi.useRealTimers());
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

  it("lets go some seconds after the last touch, and only if there is something", () => {
    const { rerender } = render(<Harness held={null} />);
    wait(LET_GO_AFTER_MS * 2);
    expect(onLetGo).not.toHaveBeenCalled();

    rerender(<Harness held="one" />);
    wait(LET_GO_AFTER_MS - 100);
    fireEvent.pointerDown(document.body, { pointerId: 1 });
    fireEvent.pointerUp(document.body, { pointerId: 1 });
    wait(LET_GO_AFTER_MS - 100);
    expect(onLetGo).not.toHaveBeenCalled();
    wait(200);
    expect(onLetGo).toHaveBeenCalledOnce();
  });

  it("waits as long as a finger is down", () => {
    render(<Harness held="one" />);
    fireEvent.pointerDown(document.body, { pointerId: 1 });
    wait(LET_GO_AFTER_MS * 3);
    expect(onLetGo).not.toHaveBeenCalled();
    fireEvent.pointerUp(document.body, { pointerId: 1 });
    wait(LET_GO_AFTER_MS);
    expect(onLetGo).toHaveBeenCalledOnce();
  });

  it("waits as long as the keyboard is on its slider", () => {
    render(<Harness held="one" />);
    act(() => screen.getByRole("textbox").focus());
    wait(LET_GO_AFTER_MS * 3);
    expect(onLetGo).not.toHaveBeenCalled();
    act(() => screen.getByRole("textbox").blur());
    wait(LET_GO_AFTER_MS);
    expect(onLetGo).toHaveBeenCalledOnce();
  });
});
