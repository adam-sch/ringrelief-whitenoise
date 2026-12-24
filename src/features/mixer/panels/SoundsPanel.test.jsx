import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { STARS_STORAGE_KEY } from "../sound-browser";
import { useSavedData } from "../use-saved-data";
import { SoundsPanel } from "./SoundsPanel";

function Harness() {
  const [on, setOn] = useState(() => new Set());
  const { stars, changeStars } = useSavedData();
  return (
    <SoundsPanel
      open
      onClose={() => {}}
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
const view = (name) =>
  within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name });

describe("SoundsPanel", () => {
  beforeEach(() => localStorage.clear());

  it("opens on the starred sounds", () => {
    render(<Harness />);
    expect(view("Starred")).toHaveAttribute("aria-pressed", "true");
    expect(sound("Summer night in Georgia")).not.toBeChecked();
    expect(screen.queryByRole("switch", { name: "Night in a field" })).toBeNull();
  });

  it("shows every sound, or one category", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(view("All"));
    expect(screen.getAllByRole("switch")).toHaveLength(SOUNDS.length);
    await user.click(view("Night"));
    expect(screen.getAllByRole("switch")).toHaveLength(
      SOUNDS.filter((s) => s.category === "night").length,
    );
  });

  it("turns a sound on, which then shows with the starred ones", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(view("Night"));
    await user.click(sound("Night in a field"));
    expect(sound("Night in a field")).toBeChecked();
    await user.click(view("Starred"));
    expect(sound("Night in a field")).toBeChecked();

    // Turned off again it stays put, so a slip can be undone.
    await user.click(sound("Night in a field"));
    expect(sound("Night in a field")).not.toBeChecked();
  });

  it("searches every category, whichever one was open", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(view("Rain"));
    await user.type(screen.getByRole("searchbox", { name: "Search sounds" }), "lebanon");
    expect(sound("Night insects (Lebanon)")).toBeInTheDocument();
    expect(view("All")).toHaveAttribute("aria-pressed", "true");

    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "zzzz");
    expect(screen.getByText("No sounds match “zzzz”.")).toBeInTheDocument();
    await user.click(view("Starred"));
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(sound("Pink noise")).toBeInTheDocument();
  });

  it("keeps a sound's star and credit in its details, one sound at a time", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const recordings = SOUNDS.filter((s) => s.kind === "recording" && s.category === "night");
    const [first, second] = recordings;
    await user.click(view("Night"));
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
    await user.click(details("Summer night in Georgia"));
    await user.click(screen.getByRole("button", { name: "Star Summer night in Georgia" }));
    await user.click(view("Night"));
    await user.click(details("Night in a field"));
    const star = screen.getByRole("button", { name: "Star Night in a field" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    await user.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(Object.values(JSON.parse(localStorage.getItem(STARS_STORAGE_KEY)))).toEqual([
      false,
      true,
    ]);

    await user.click(view("Starred"));
    expect(sound("Night in a field")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Summer night in Georgia" })).toBeNull();
  });
});
