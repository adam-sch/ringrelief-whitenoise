import { act, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import Mixer from "./Mixer";
import { loadSavedMixes, MIXES_STORAGE_KEY } from "./saved-mixes";
import { loadStars, STARS_STORAGE_KEY } from "./sound-browser";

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
