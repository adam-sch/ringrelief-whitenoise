import { useLayoutEffect, useSyncExternalStore } from "react";
import { createSafeStorage } from "@/features/mixer/safe-storage";
import { themes } from "@/themes";
import { DEFAULT_THEME } from "@/themes/list";
import { applyTheme } from "./apply-theme";
import { loadThemeId, storeThemeId } from "./theme-storage";

const findTheme = (id) => themes.find((theme) => theme.id === id);

/**
 * The theme on screen, for every component that asks. It is a store outside React because
 * the mixer, the picture and the picker all need it and none of them owns it.
 *
 * @param {import("@/features/mixer/safe-storage").TextStorage} [storage]
 */
export function createThemeStore(storage = createSafeStorage()) {
  /** Read once, at the first use in the browser; another tab's choice is for the next visit. */
  let current = null;
  let isSaved = true;
  const listeners = new Set();
  return {
    get: () => (current ??= findTheme(loadThemeId(storage))),
    /** Whether the choice will still be there at the next visit. */
    isSaved: () => isSaved,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** @param {string} id */
    choose(id) {
      const theme = findTheme(id);
      if (!theme) return;
      current = theme;
      // Before React renders: whatever draws with the tokens then finds the new ones.
      applyTheme(theme);
      isSaved = storeThemeId(id, storage);
      listeners.forEach((listener) => listener());
    },
  };
}

const store = createThemeStore();
const getServerTheme = () => findTheme(DEFAULT_THEME.id);

/**
 * @returns {{ theme: import("@/themes").Theme, themes: typeof themes, choose: (id: string) => void, isSaved: boolean }}
 *   `isSaved` is false if the choice could not be stored and lasts only for this visit
 */
export function useTheme() {
  const theme = useSyncExternalStore(store.subscribe, store.get, getServerTheme);
  const isSaved = useSyncExternalStore(store.subscribe, store.isSaved, () => true);
  // The head script has done this already, unless React had to rebuild the page and thereby
  // reset the attribute.
  useLayoutEffect(() => applyTheme(theme), [theme]);
  return { theme, themes, choose: store.choose, isSaved };
}
