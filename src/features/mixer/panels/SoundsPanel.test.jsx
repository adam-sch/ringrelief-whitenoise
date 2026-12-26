import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { STARS_STORAGE_KEY } from "../sound-browser";
import { useSavedData } from "../use-saved-data";
import { SoundsPanel } from "./SoundsPanel";

function Harness({ onClose = () => {} }) {
  const [on, setOn] = useState(() => new Set());
  const { stars, changeStars } = useSavedData();
  return (
    <SoundsPanel
      open
      onClose={onClose}
      isOn={(id) => on.has(id)}
      stars={stars}
      onStarsChange={changeStars}
      onToggle={(id) =>
        setOn((current) => {
          const next = new Set(current);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        })
      }
    />
  );
}

const sound = (name) => screen.getByRole("switch", { name });
const details = (name) => screen.getByRole("button", { name: `Details of ${name}` });
const categories = () => screen.queryByRole("group", { name: "Category" });
const back = () => userEvent.click(screen.getByRole("button", { name: "Back to Sounds" }));

/** Opens a category from the menu. @param {string} name */
const view = (name) =>
  userEvent.click(within(categories()).getByRole("button", { name: new RegExp(`^${name}`) }));

describe("SoundsPanel", () => {
  beforeEach(() => localStorage.clear());

  it("opens on the categories, and shows the sounds of one", async () => {
    render(<Harness />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(within(categories()).getAllByRole("button")).toHaveLength(
      new Set(SOUNDS.map((s) => s.category)).size + 2, // and "Starred" and "More"
    );

    await view("Night");
    expect(categories()).toBeNull();
    expect(screen.getAllByRole("switch")).toHaveLength(
      SOUNDS.filter((s) => s.category === "night").length,
    );
    await back();
    expect(categories()).toBeInTheDocument();
  });

  it("goes back to the categories with Escape too, then closes", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await view("Rain");
    await userEvent.keyboard("{Escape}");
    expect(categories()).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("turns a sound on, which then shows with the starred ones and in the menu", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await view("Night");
    await user.click(sound("Night in a field"));
    expect(sound("Night in a field")).toBeChecked();
    await back();
    expect(within(categories()).getByRole("button", { name: "Night, on" })).toBeInTheDocument();
    await view("Starred");
    expect(sound("Night in a field")).toBeChecked();

    // Turned off again it stays put, so a slip can be undone.
    await user.click(sound("Night in a field"));
    expect(sound("Night in a field")).not.toBeChecked();
  });

  it("searches every category", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const search = screen.getByRole("searchbox", { name: "Search sounds" });
    await user.type(search, "lebanon");
    expect(sound("Night insects (Lebanon)")).toBeInTheDocument();
    expect(categories()).toBeNull();

    await user.clear(search);
    await user.type(search, "zzzz");
    expect(screen.getByText("No sounds match “zzzz”.")).toBeInTheDocument();
    await user.clear(search);
    expect(categories()).toBeInTheDocument();
  });

  it("keeps a sound's star and credit in its details, one sound at a time", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const recordings = SOUNDS.filter((s) => s.kind === "recording" && s.category === "night");
    const [first, second] = recordings;
    await view("Night");
    expect(screen.queryByText(first.credit.author, { exact: false })).toBeNull();

    await user.click(details(first.label));
    expect(details(first.label)).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: `“${first.credit.title}”` })).toHaveAttribute(
      "href",
      first.credit.url,
    );
    expect(sound(first.label)).not.toBeChecked();

    await user.click(details(second.label));
    expect(details(first.label)).toHaveAttribute("aria-expanded", "false");
    await user.click(details(second.label));
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stars and un-stars a sound, and remembers it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await view("Starred");
    await user.click(details("Summer night in Georgia"));
    await user.click(screen.getByRole("button", { name: "Star Summer night in Georgia" }));
    await back();
    await view("Night");
    await user.click(details("Night in a field"));
    const star = screen.getByRole("button", { name: "Star Night in a field" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    await user.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(Object.values(JSON.parse(localStorage.getItem(STARS_STORAGE_KEY)))).toEqual([
      false,
      true,
    ]);

    await back();
    await view("Starred");
    expect(sound("Night in a field")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Summer night in Georgia" })).toBeNull();
  });
});
