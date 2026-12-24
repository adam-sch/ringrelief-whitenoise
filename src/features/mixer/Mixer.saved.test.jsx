import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBackup } from "./backup";
import Mixer from "./Mixer";
import { createInitialState } from "./mixer-state";
import { STORAGE_KEY, toMix } from "./mixer-storage";
import { loadSavedMixes, MIXES_STORAGE_KEY } from "./saved-mixes";
import { loadStars, STARS_STORAGE_KEY } from "./sound-browser";
import { mixerPage } from "./testing/mixer-page";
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

  /** What a person does in a tab. */
  const pageIn = (tab) => mixerPage(userEvent.setup(), tab);
  const saveMix = (tab, name) => pageIn(tab).saveMix(name);

  /** Every sound's star is in the Sounds panel's view of all sounds. */
  async function openAllSounds(tab) {
    const page = pageIn(tab);
    await page.open("Sounds");
    await page.click("All");
  }

  async function toggleStar(tab, label) {
    await openAllSounds(tab);
    await pageIn(tab).click(`Details of ${label}`);
    await pageIn(tab).click(`Star ${label}`);
    await pageIn(tab).close();
  }

  describe("two tabs", () => {
    it("keeps mixes saved in both, and shows them in both", async () => {
      const a = openTab();
      const b = openTab();
      await saveMix(a, "From A");
      await saveMix(b, "From B");
      expect(loadSavedMixes().map((mix) => mix.name)).toEqual(["From A", "From B"]);

      expect(a.getByRole("button", { name: "Load From A" })).toBeInTheDocument();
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

      await openAllSounds(a);
      await pageIn(a).click("Details of Pink noise");
      const star = a.getByRole("button", { name: "Star Pink noise" });
      expect(star).toHaveAttribute("aria-pressed", "true");
      tellTabs(STARS_STORAGE_KEY);
      expect(star).toHaveAttribute("aria-pressed", "false");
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
    const isOn = (tab, name) => pageIn(tab).isOn(name);
    async function openMixes() {
      const tab = openTab();
      await pageIn(tab).open("Saved mixes");
      return tab;
    }
    const store = (...mixes) => localStorage.setItem(MIXES_STORAGE_KEY, JSON.stringify(mixes));
    const mixOf = (name, ...ids) => ({
      name,
      mix: { sounds: Object.fromEntries(ids.map((id) => [id, { enabled: true, volume: 0.4 }])) },
    });

    it("puts a deleted mix back, exactly as it was stored", async () => {
      const mixes = [mixOf("A", "tone"), mixOf("B", "gone"), mixOf("C", "tone")];
      store(...mixes);
      const tab = await openMixes();
      await click(tab, "Delete B");
      expect(loadSavedMixes().map((mix) => mix.name)).toEqual(["A", "C"]);
      expect(tab.getByText(/Deleted B\./)).toBeInTheDocument();

      await click(tab, "Undo");
      expect(loadSavedMixes()).toEqual(mixes);
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    });

    it("offers it for the only mix too", async () => {
      store(mixOf("A", "tone"));
      const tab = await openMixes();
      await click(tab, "Load A");
      await click(tab, "Delete A");
      await click(tab, "Undo");
      expect(tab.getByRole("button", { name: "Load A" })).toHaveAttribute("aria-current", "true");
    });

    it("brings back the sounds a loaded mix replaced", async () => {
      store(mixOf("A", "brown-noise"));
      const tab = await openMixes();
      await click(tab, "Load A");
      // Nothing was on, so there is nothing to bring back.
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();

      await pageIn(tab).toggle("Brown noise", "White noise");
      expect(isOn(tab, "Brown noise")).toBe(false);
      await pageIn(tab).open("Saved mixes");
      await click(tab, "Load A");
      expect(isOn(tab, "White noise")).toBe(false);
      await click(tab, "Undo");
      expect(isOn(tab, "White noise")).toBe(true);
      expect(isOn(tab, "Brown noise")).toBe(false);
    });

    it("goes away on the next change", async () => {
      store(mixOf("A", "brown-noise"), mixOf("B", "tone"));
      const tab = await openMixes();
      await click(tab, "Delete A");
      expect(tab.getByRole("button", { name: "Undo" })).toBeInTheDocument();
      await pageIn(tab).toggle("White noise");
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();

      await pageIn(tab).open("Saved mixes");
      await click(tab, "Load B");
      expect(tab.getByRole("button", { name: "Undo" })).toBeInTheDocument();
      await saveMix(tab, "C");
      expect(tab.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    });

    it("stays on offer on the main screen after the panel is closed", async () => {
      store(mixOf("A", "brown-noise"));
      const tab = openTab();
      await pageIn(tab).toggle("White noise");
      await pageIn(tab).open("Saved mixes");
      await click(tab, "Load A");
      await pageIn(tab).close();
      expect(isOn(tab, "Brown noise")).toBe(true);
      await click(tab, "Undo");
      expect(isOn(tab, "White noise")).toBe(true);
      expect(isOn(tab, "Brown noise")).toBe(false);
    });

    it("says how many sounds of a loaded mix no longer exist", async () => {
      store(mixOf("A", "tone", "gone", "gone-too"), mixOf("B", "tone", "gone"));
      const tab = await openMixes();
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
      await pageIn(tab).toggle("White noise");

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

  describe("backup", () => {
    const user = userEvent.setup();
    const sounds = (...ids) => ({
      sounds: Object.fromEntries(ids.map((id) => [id, { enabled: true, volume: 0.4 }])),
    });
    const storeMixes = (mixes) => localStorage.setItem(MIXES_STORAGE_KEY, JSON.stringify(mixes));
    async function restore(tab, text) {
      const mixes = await pageIn(tab).open("Saved mixes");
      await user.upload(mixes.getByLabelText("Backup file"), new File([text], "backup.json"));
    }

    /** Presses "Back up" and returns the text of the file the browser would download. */
    async function backUp(tab) {
      const createObjectURL = vi.fn(() => "blob:backup");
      vi.stubGlobal(
        "URL",
        Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL: vi.fn() }),
      );
      let fileName;
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click() {
        fileName = this.download;
      });
      await pageIn(tab).open("Saved mixes");
      await user.click(tab.getByRole("button", { name: "Back up" }));
      vi.unstubAllGlobals();
      expect(fileName).toMatch(/^ringrelief-backup-.*\.json$/);
      return createObjectURL.mock.calls[0][0].text();
    }

    it("brings everything back in an empty browser, sounds that are gone included", async () => {
      const mixes = [{ name: "Night", mix: sounds("tone", "gone") }];
      storeMixes(mixes);
      localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify({ gone: true, tone: false }));
      const { container, unmount } = render(<Mixer />);
      const old = within(container);
      await pageIn(old).toggle("Brown noise");
      const file = await backUp(old);
      unmount();
      localStorage.clear();

      const tab = openTab();
      await restore(tab, file);

      expect(await tab.findByText("Restored. Mixes: 1 added, 0 replaced.")).toBeInTheDocument();
      expect(loadSavedMixes()).toEqual(mixes);
      expect(loadStars()).toEqual({ gone: true, tone: false });
      expect(tab.getByRole("button", { name: "Load Night" })).toBeInTheDocument();
      expect(tab.getByRole("button", { name: "Turn off Brown noise" })).toBeInTheDocument();
    });

    it("merges with what is there and leaves the sounds that are on alone", async () => {
      storeMixes([
        { name: "Night", mix: sounds("tone") },
        { name: "Mine", mix: sounds("tone") },
      ]);
      localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify({ "white-noise": false }));
      const tab = openTab();
      await pageIn(tab).toggle("Pink noise");

      const night = { name: "night", mix: sounds("brown-noise") };
      const rain = { name: "Rain", mix: sounds("rain-skylight") };
      const file = createBackup({
        mixer: sounds("brown-noise"),
        mixes: [night, rain],
        stars: { tone: false },
      });
      await restore(tab, file);

      expect(await tab.findByText("Restored. Mixes: 1 added, 1 replaced.")).toBeInTheDocument();
      expect(loadSavedMixes()).toEqual([night, { name: "Mine", mix: sounds("tone") }, rain]);
      expect(loadStars()).toEqual({ "white-noise": false, tone: false });
      expect(tab.getByRole("button", { name: "Turn off Pink noise" })).toBeInTheDocument();
      expect(pageIn(tab).level("Brown noise")).toBeNull();
    });

    describe("undo", () => {
      const oldMixes = [
        { name: "Night", mix: sounds("tone", "gone") },
        { name: "Mine", mix: sounds("tone") },
      ];
      const oldStars = { gone: true, tone: false };
      const file = createBackup({
        mixer: { masterVolume: 0.9, ...sounds("brown-noise") },
        mixes: [
          { name: "Night", mix: sounds("brown-noise") },
          { name: "Rain", mix: sounds("rain-skylight") },
        ],
        stars: { tone: true, "pink-noise": false },
      });
      const undoButton = (tab) => tab.queryByRole("button", { name: "Undo" });

      /** A tab with mixes and stars of its own, right after restoring `file`. */
      async function restoredTab({ on } = {}) {
        storeMixes(oldMixes);
        localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify(oldStars));
        const tab = openTab();
        if (on) await pageIn(tab).toggle(on);
        await restore(tab, file);
        await tab.findByText("Restored. Mixes: 1 added, 1 replaced.");
        return tab;
      }

      it("puts mixes, stars and the current mix back as they were", async () => {
        const tab = await restoredTab();
        fireEvent(window, new Event("pagehide")); // the restored mix is saved
        expect(loadSavedMixes()).not.toEqual(oldMixes);
        expect(tab.getByRole("button", { name: "Turn off Brown noise" })).toBeInTheDocument();

        await user.click(undoButton(tab));

        expect(loadSavedMixes()).toEqual(oldMixes);
        expect(loadStars()).toEqual(oldStars);
        expect(await tab.findByText("No sounds are on.")).toBeInTheDocument();
        fireEvent(window, new Event("pagehide"));
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual(toMix(createInitialState()));
        expect(undoButton(tab)).not.toBeInTheDocument();
        expect(tab.queryByText(/^Restored/)).not.toBeInTheDocument();
      });

      it("keeps the sounds that were on", async () => {
        const tab = await restoredTab({ on: "White noise" });
        await user.click(undoButton(tab));
        expect(loadSavedMixes()).toEqual(oldMixes);
        expect(tab.getByRole("button", { name: "Turn off White noise" })).toBeInTheDocument();
      });

      it("is no longer offered once a star or another tab's change would be lost", async () => {
        const tab = await restoredTab();
        await toggleStar(tab, "White noise");
        expect(undoButton(tab)).not.toBeInTheDocument();

        await restore(tab, file);
        await waitFor(() => expect(undoButton(tab)).toBeInTheDocument());
        tellTabs(MIXES_STORAGE_KEY);
        expect(undoButton(tab)).not.toBeInTheDocument();
      });
    });

    it("changes nothing for a bad file, and says why", async () => {
      storeMixes([{ name: "Night", mix: sounds("tone") }]);
      const before = { ...localStorage };
      const tab = openTab();
      await restore(tab, "not a backup");

      expect(await tab.findByRole("alert")).toHaveTextContent(
        "Nothing restored. This file is not a ringrelief backup.",
      );
      expect({ ...localStorage }).toEqual(before);
    });
  });

  it("keeps a copy of damaged mixes, stars and current mix before replacing them", async () => {
    const keys = [MIXES_STORAGE_KEY, STARS_STORAGE_KEY, STORAGE_KEY];
    for (const key of keys) localStorage.setItem(key, `{"cut off ${key}`);
    const tab = openTab();
    for (const key of keys) expect(localStorage.getItem(`${key}:damaged`)).toBeNull();

    await saveMix(tab, "New");
    await toggleStar(tab, "Pink noise");
    await pageIn(tab).toggle("White noise");
    fireEvent(window, new Event("pagehide"));

    for (const key of keys) {
      expect(() => JSON.parse(localStorage.getItem(key))).not.toThrow();
      expect(localStorage.getItem(`${key}:damaged`)).toBe(`{"cut off ${key}`);
    }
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
