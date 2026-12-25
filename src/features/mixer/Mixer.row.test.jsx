import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Mixer from "./Mixer";
import { STORAGE_KEY } from "./mixer-storage";
import { AFTER_MS } from "./row-room";
import { drag, mixerPage, TEST_WIDTH_PX } from "./testing/mixer-page";
import { LET_GO_AFTER_MS } from "./use-let-go";

/** The screen in a theme whose scale opens in the row of the bar. */
describe("Mixer with the scale in the row", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(TEST_WIDTH_PX);
    localStorage.setItem("ringrelief:theme:v1", JSON.stringify("timber"));
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        masterVolume: 0.7,
        sounds: {
          "pink-noise": { enabled: true, volume: 0.4 },
          "brown-noise": { enabled: true, volume: 0.46 },
          tone: { enabled: true, volume: 0.1 },
        },
      }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setUp() {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Mixer />);
    return { user, page: mixerPage(user) };
  }
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));
  const rowOf = (slider) => slider.closest("[data-row]");
  const face = (slider) => rowOf(slider).querySelector(".face-grip");
  const isOpen = (slider) => rowOf(slider).hasAttribute("data-open");
  const saved = () => {
    fireEvent(window, new Event("pagehide"));
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  };

  it("has nothing in hand at first, and opens the bar that is tapped", async () => {
    const { user, page } = setUp();
    expect(screen.queryByRole("region", { name: "In hand" })).toBeNull();
    const before = saved();
    await user.click(page.level("Brown noise"));
    expect(isOpen(page.level("Brown noise"))).toBe(true);
    expect(page.inHand().getByRole("heading")).toHaveTextContent("Brown noise");
    expect(page.fine()).toHaveAccessibleName("Brown noise level, fine");
    expect(saved()).toEqual(before);
  });

  it("is set coarsely on the bar and finely on the scale in the row", () => {
    const { page } = setUp();
    const pink = page.level("Pink noise");
    drag(pink.parentElement, 40);
    expect(pink).toHaveAttribute("aria-valuetext", "50.0%");
    drag(face(pink), 40);
    expect(pink).toHaveAttribute("aria-valuetext", "50.5%");
    expect(saved().sounds["brown-noise"].volume).toBe(0.46);
  });

  it("opens one bar at a time, and closes it after a while or with a tap beside it", async () => {
    const { user, page } = setUp();
    await user.click(page.level("Pink noise"));
    wait(AFTER_MS + 700);
    await user.click(page.level("Pure tone"));
    expect(isOpen(page.level("Pink noise"))).toBe(false);
    expect(isOpen(page.level("Pure tone"))).toBe(true);
    act(() => document.activeElement.blur());
    wait(LET_GO_AFTER_MS);
    expect(isOpen(page.level("Pure tone"))).toBe(false);

    await user.click(page.level("Pink noise"));
    await user.click(document.querySelector(".stage"));
    expect(isOpen(page.level("Pink noise"))).toBe(false);
  });

  it("changes nothing by a drag on a row that is still making way", async () => {
    const { user, page } = setUp();
    await user.click(page.level("Pink noise"));
    drag(page.level("Brown noise").parentElement, 80);
    expect(page.level("Brown noise")).toHaveAttribute("aria-valuetext", "46.0%");
    wait(AFTER_MS + 10);
    drag(page.level("Brown noise").parentElement, 80);
    expect(page.level("Brown noise")).toHaveAttribute("aria-valuetext", "66.0%");
  });

  it("closes an open bar with Escape", async () => {
    const { user, page } = setUp();
    act(() => page.level("Pink noise").focus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(page.fine()).toHaveFocus());
    await user.keyboard("{ArrowRight}");
    expect(page.level("Pink noise")).toHaveAttribute("aria-valuetext", "40.1%");
    await user.keyboard("{Escape}");
    expect(isOpen(page.level("Pink noise"))).toBe(false);
    expect(document.body).not.toHaveFocus();
  });

  it("keeps the way back at the foot when a bar closes by itself", async () => {
    const { user, page } = setUp();
    const pink = page.level("Pink noise");
    drag(pink.parentElement, 40);
    wait(LET_GO_AFTER_MS);
    expect(isOpen(pink)).toBe(false);
    expect(page.inHand().getByRole("heading")).toHaveTextContent("Pink noise");
    await user.click(page.inHand().getByRole("button", { name: "Undo to 40.0%" }));
    expect(pink).toHaveAttribute("aria-valuetext", "40.0%");
    expect(isOpen(pink)).toBe(false);

    const drift = await page.open("Gentle drift");
    const far = drift.getByRole("slider", { name: "How far" });
    drag(far.parentElement, 40);
    wait(LET_GO_AFTER_MS);
    expect(isOpen(far)).toBe(false);
    expect(page.inHand().getByRole("button", { name: /^Undo to/ })).toBeInTheDocument();
  });

  it("opens the timer's bar at once and leaves it open, and closes everything with the sheet", async () => {
    const { page } = setUp();
    const timer = await page.open("Sleep timer");
    const bar = timer.getByRole("slider", { name: "Stop after" });
    expect(isOpen(bar)).toBe(true);
    wait(3 * LET_GO_AFTER_MS);
    expect(isOpen(bar)).toBe(true);
    await page.close();
    expect(screen.queryByRole("region", { name: "In hand" })).toBeNull();
  });

  it("says that a theme can't be saved, once the themes are closed", async () => {
    const { user, page } = setUp();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    const themes = await page.open("Themes");
    await user.click(themes.getByRole("button", { name: /^Water/ }));
    expect(screen.queryByRole("alert")).toBeNull();
    await page.close();
    expect(screen.getByRole("alert")).toHaveTextContent(/^Not saved:/);
    vi.mocked(Storage.prototype.setItem).mockRestore();
    await page.open("Themes");
    await user.click(themes.getByRole("button", { name: /^Timber/ }));
    await page.close();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps what was set when the theme changes, and changes nothing by it", async () => {
    const { user, page } = setUp();
    drag(page.level("Pink noise").parentElement, 40);
    const before = saved();
    const themes = await page.open("Themes");
    await user.click(themes.getByRole("button", { name: /^Water/ }));
    await page.close();
    expect(document.querySelector(".mixer")).toHaveAttribute("data-way", "under");
    expect(page.inHand().getByRole("status")).toHaveTextContent("50.0%");
    expect(saved()).toEqual(before);
  });
});
