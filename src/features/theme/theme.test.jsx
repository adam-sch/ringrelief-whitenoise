import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { themes } from "@/themes";
import { DEFAULT_THEME } from "@/themes/list";
import { Picture, ThemeChoices, useTheme } from ".";
import { THEME_KEY } from "./theme-storage";
import { createThemeStore } from "./use-theme";

const FRAME = { playing: false, dragging: false, covered: false, sounds: [], held: null };

function CurrentTheme() {
  return <p>{useTheme().theme.name}</p>;
}

afterEach(() => vi.restoreAllMocks());

describe("theme store", () => {
  it("reads once, and writes only when the user chooses", () => {
    localStorage.setItem(THEME_KEY, '"unknown"');
    const store = createThemeStore();
    expect(store.get().id).toBe(DEFAULT_THEME.id);
    expect(localStorage.getItem(THEME_KEY)).toBe('"unknown"');
    localStorage.setItem(THEME_KEY, '"timber"'); // another tab
    expect(store.get().id).toBe(DEFAULT_THEME.id);
    store.choose("water");
    expect(localStorage.getItem(THEME_KEY)).toBe('"water"');
  });

  it("keeps the choice for the visit when storage is blocked", () => {
    const fail = () => {
      throw new Error("blocked");
    };
    const store = createThemeStore({ getItem: fail, setItem: fail });
    expect(store.isSaved()).toBe(true); // nothing to save yet
    store.choose("timber");
    expect(store.get().id).toBe("timber");
    expect(store.isSaved()).toBe(false);
  });

  it("sets the attribute before it tells anybody, and ignores an id it doesn't know", () => {
    const store = createThemeStore();
    const seen = [];
    store.subscribe(() => seen.push(document.documentElement.dataset.theme));
    store.choose("water");
    store.choose("nothing");
    expect(seen).toEqual(["water"]);
    expect(store.get().id).toBe("water");
  });
});

describe("ThemeChoices", () => {
  it("shows every theme with its line, changes at once and leaves the focus where it is", async () => {
    render(
      <>
        <CurrentTheme />
        <ThemeChoices />
      </>,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    themes.forEach(({ name, line }, i) => {
      expect(buttons[i]).toHaveTextContent(name);
      expect(buttons[i]).toHaveTextContent(line);
    });

    await userEvent.click(screen.getByRole("button", { name: /^Timber/ }));
    expect(screen.getByText("Timber", { selector: "p" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("timber");
    const timber = screen.getByRole("button", { name: /^Timber/ });
    expect(timber).toHaveFocus();
    expect(timber).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /^Lantern/ }));
  });
});

describe("Picture", () => {
  it("puts the attribute back when it mounts", () => {
    delete document.documentElement.dataset.theme;
    render(<Picture frame={FRAME} />);
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME.id);
  });

  it("takes nothing with it when it fails", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
      throw new Error("broken");
    });
    const { container } = render(
      <>
        <p>The mixer</p>
        <Picture frame={FRAME} />
      </>,
    );
    act(() => {});
    expect(screen.getByText("The mixer")).toBeInTheDocument();
    expect(container.querySelector("canvas")).toBeNull();
  });
});
