import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Mixer from "./Mixer";
import { STORAGE_KEY } from "./mixer-storage";
import { loadSavedMixes, MIXES_STORAGE_KEY } from "./saved-mixes";
import { loadStars, STARS_STORAGE_KEY } from "./sound-browser";
import { SAVE_DELAY_MS } from "./use-persisted-mix";

/** What happens to the user's saved data: mixes, stars and the current mix. */
describe("saved data", () => {
  afterEach(() => vi.restoreAllMocks());

  /** Like another tab: it shares localStorage but not state. */
  const openTab = () => within(render(<Mixer />).container);

  /** The browser tells a tab about writes from other tabs, never about its own. */
  const tellTabs = (key) =>
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key }));
    });

  async function saveMix(tab, name) {
    const user = userEvent.setup();
    await user.type(tab.getByRole("textbox", { name: "Mix name" }), name);
    await user.click(tab.getByRole("button", { name: "Save current mix" }));
  }

  async function toggleStar(tab, label) {
    const user = userEvent.setup();
    await user.click(tab.getByRole("button", { name: /^Browse all/ }));
    await user.click(tab.getByRole("button", { name: `Show ${label} on the main screen` }));
    await user.click(tab.getByRole("button", { name: "Done" }));
  }

  describe("two tabs", () => {
    it("keeps mixes saved in both, and shows them in both", async () => {
      const a = openTab();
      const b = openTab();
      await saveMix(a, "From A");
      await saveMix(b, "From B");
      expect(loadSavedMixes().map((mix) => mix.name)).toEqual(["From A", "From B"]);

      expect(a.queryByRole("button", { name: "Load From B" })).not.toBeInTheDocument();
      tellTabs(MIXES_STORAGE_KEY);
      expect(a.getByRole("button", { name: "Load From B" })).toBeInTheDocument();
    });

    it("keeps stars set in both, and shows them in both", async () => {
      const a = openTab();
      const b = openTab();
      await toggleStar(a, "Night in a field");
      await toggleStar(b, "Pink noise");
      expect(loadStars()).toEqual({ "crickets-night-field": true, "pink-noise": false });

      expect(a.getByRole("button", { name: "Pink noise" })).toBeInTheDocument();
      tellTabs(STARS_STORAGE_KEY);
      expect(a.queryByRole("button", { name: "Pink noise" })).not.toBeInTheDocument();
    });
  });

  describe("the current mix", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const setVolume = (tab, percent) =>
      fireEvent.change(tab.getByRole("slider", { name: "Master volume" }), {
        target: { value: String(percent) },
      });
    const storedVolume = () => JSON.parse(localStorage.getItem(STORAGE_KEY))?.masterVolume;

    it("is not rewritten just because the page opened", () => {
      const text = JSON.stringify({ sounds: { gone: { enabled: true, volume: 0.4 } } });
      localStorage.setItem(STORAGE_KEY, text);
      openTab();
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
      fireEvent(window, new Event("pagehide"));
      expect(localStorage.getItem(STORAGE_KEY)).toBe(text);
    });

    it("is written once, after a drag has stopped", () => {
      const tab = openTab();
      const setItem = vi.spyOn(Storage.prototype, "setItem");
      for (const percent of [10, 20, 30]) {
        setVolume(tab, percent);
        vi.advanceTimersByTime(SAVE_DELAY_MS - 1);
      }
      expect(setItem).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(setItem).toHaveBeenCalledTimes(1);
      expect(storedVolume()).toBe(0.3);
    });

    it("is written at once when the page is left or hidden", () => {
      const tab = openTab();
      setVolume(tab, 10);
      fireEvent(window, new Event("pagehide"));
      expect(storedVolume()).toBe(0.1);

      setVolume(tab, 20);
      const visibility = vi.spyOn(document, "visibilityState", "get");
      fireEvent(document, new Event("visibilitychange"));
      expect(storedVolume()).toBe(0.1);
      visibility.mockReturnValue("hidden");
      fireEvent(document, new Event("visibilitychange"));
      expect(storedVolume()).toBe(0.2);
    });

    it("says when it could not be saved, until it is", () => {
      const tab = openTab();
      const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("full");
      });
      setVolume(tab, 10);
      act(() => vi.advanceTimersByTime(SAVE_DELAY_MS));
      expect(tab.getByRole("alert")).toHaveTextContent(/^Not saved/);

      setItem.mockRestore();
      setVolume(tab, 20);
      act(() => vi.advanceTimersByTime(SAVE_DELAY_MS));
      expect(tab.queryByRole("alert")).not.toBeInTheDocument();
      expect(storedVolume()).toBe(0.2);
    });
  });

  describe("undo", () => {
    const user = userEvent.setup();
    const click = (tab, name) => user.click(tab.getByRole("button", { name }));
    const isOn = (tab, name) =>
      tab.getByRole("button", { name }).getAttribute("aria-pressed") === "true";
    const store = (...mixes) => localStorage.setItem(MIXES_STORAGE_KEY, JSON.stringify(mixes));
    const mixOf = (name, ...ids) => ({
      name,
      mix: { sounds: Object.fromEntries(ids.map((id) => [id, { enabled: true, volume: 0.4 }])) },
    });

    it("puts a deleted mix back, exactly as it was stored", async () => {
      const mixes = [mixOf("A", "tone"), mixOf("B", "gone"), mixOf("C", "tone")];
      store(...mixes);
      const tab = openTab();
      await click(tab, "Delete B");
      expect(loadSavedMixes().map((mix) => mix.name)).toEqual(["A", "C"]);
      expect(tab.getByText(/Deleted B\./)).toBeInTheDocument();

      await click(tab, "Undo");
      expect(loadSavedMixes()).toEqual(mixes);
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    });

    it("offers it for the only mix too", async () => {
      store(mixOf("A", "tone"));
      const tab = openTab();
      await click(tab, "Load A");
      await click(tab, "Delete A");
      await click(tab, "Undo");
      expect(tab.getByRole("button", { name: "Load A" })).toHaveAttribute("aria-current", "true");
    });

    it("brings back the sounds a loaded mix replaced", async () => {
      store(mixOf("A", "brown-noise"));
      const tab = openTab();
      await click(tab, "Load A");
      // Nothing was on, so there is nothing to bring back.
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();

      await click(tab, "Turn off Brown noise");
      await click(tab, "White noise");
      await click(tab, "Load A");
      expect(isOn(tab, "White noise")).toBe(false);
      await click(tab, "Undo");
      expect(isOn(tab, "White noise")).toBe(true);
      expect(isOn(tab, "Brown noise")).toBe(false);
    });

    it("goes away on the next change", async () => {
      store(mixOf("A", "brown-noise"), mixOf("B", "tone"));
      const tab = openTab();
      await click(tab, "Delete A");
      await click(tab, "White noise");
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();

      await click(tab, "Load B");
      expect(tab.getByRole("button", { name: "Undo" })).toBeInTheDocument();
      await saveMix(tab, "C");
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    });

    it("says how many sounds of a loaded mix no longer exist", async () => {
      store(mixOf("A", "tone", "gone", "gone-too"), mixOf("B", "tone", "gone"));
      const tab = openTab();
      await click(tab, "Load A");
      expect(tab.getByText(/2 of its sounds no longer exist\./)).toBeInTheDocument();
      await click(tab, "Load B");
      expect(tab.getByText(/1 of its sounds no longer exists\./)).toBeInTheDocument();
    });
  });

  describe("share links", () => {
    /** Like tapping a link to the app in a tab that already has it open. */
    const follow = (hash) => {
      window.location.hash = hash;
      return waitFor(() => expect(window.location.hash).toBe(""));
    };
    const link = (...ids) =>
      `#mix=${btoa(JSON.stringify({ sounds: Object.fromEntries(ids.map((id) => [id, { enabled: true }])) }))}`;

    it("offers a mix from a link opened in a tab that has the app already", async () => {
      const user = userEvent.setup();
      const tab = openTab();
      await user.click(tab.getByRole("button", { name: "White noise" }));

      await follow(link("brown-noise", "gone"));
      const shared = within(tab.getByRole("region", { name: "Shared mix" }));
      await user.click(shared.getByRole("button", { name: "Load it" }));
      expect(tab.getByRole("button", { name: "Turn off Brown noise" })).toBeInTheDocument();
      expect(
        tab.getByText("Loaded the shared mix. 1 of its sounds no longer exists."),
      ).toBeInTheDocument();

      await user.click(tab.getByRole("button", { name: "Undo" }));
      expect(tab.getByRole("button", { name: "Turn off White noise" })).toBeInTheDocument();
    });

    it("says when the mix in a link can't be read", async () => {
      const user = userEvent.setup();
      window.history.replaceState(null, "", "/" + link("tone").slice(0, -6));
      const tab = openTab();
      expect(window.location.hash).toBe("");
      expect(tab.getByText(/could not be read/)).toBeInTheDocument();
      expect(tab.queryByRole("button", { name: "Load it" })).not.toBeInTheDocument();

      await user.click(tab.getByRole("button", { name: "Dismiss" }));
      expect(tab.queryByText(/could not be read/)).not.toBeInTheDocument();

      await follow("#mix=%%%");
      expect(tab.getByText(/could not be read/)).toBeInTheDocument();
    });
  });

  it("keeps mixes for the visit and says so when storage is blocked", async () => {
    vi.spyOn(globalThis, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    const tab = openTab();
    expect(tab.queryByRole("alert")).not.toBeInTheDocument();

    await saveMix(tab, "One");
    await saveMix(tab, "Two");

    expect(tab.getByRole("button", { name: "Load One" })).toBeInTheDocument();
    expect(tab.getByRole("button", { name: "Load Two" })).toBeInTheDocument();
    expect(tab.getByRole("alert")).toHaveTextContent(/^Not saved/);
  });
});
