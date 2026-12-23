import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { STARS_STORAGE_KEY } from "./sound-browser";
import { SoundsSection } from "./SoundsSection";
import { useSavedData } from "./use-saved-data";

function Harness() {
  const [on, setOn] = useState(() => new Set());
  const { stars, changeStars } = useSavedData();
  return (
    <SoundsSection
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

const nightGroup = () => screen.getByRole("group", { name: /Crickets and night insects/ });
const browser = () => screen.getByRole("dialog", { name: "All sounds" });

describe("SoundsSection", () => {
  beforeEach(() => localStorage.clear());

  it("shows the curated picks of a big category and counts the rest", () => {
    render(<Harness />);
    const night = within(nightGroup());
    expect(night.getByRole("button", { name: "Summer night in Georgia" })).toBeInTheDocument();
    expect(night.queryByRole("button", { name: "Night in a field" })).toBeNull();
    const nightCount = SOUNDS.filter((s) => s.category === "night").length;
    expect(
      night.getByRole("button", {
        name: `${nightCount - 4} more Crickets and night insects sounds`,
      }),
    ).toBeInTheDocument();
  });

  it("opens the browser on a category, and a sound turned on there shows on the main screen", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(
      within(nightGroup()).getByRole("button", { name: /more Crickets and night insects/ }),
    );
    const sheet = within(browser());
    expect(sheet.getByRole("button", { name: /^Night \d+$/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(sheet.queryByRole("switch", { name: "Pink noise" })).toBeNull();

    await user.click(sheet.getByRole("switch", { name: "Night in a field" }));
    expect(sheet.getByRole("switch", { name: "Night in a field" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await user.click(sheet.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(nightGroup()).getByRole("button", { name: "Night in a field" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("searches every sound", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: `Browse all ${SOUNDS.length}` }));
    const sheet = within(browser());

    await user.type(sheet.getByRole("searchbox", { name: "Search sounds" }), "airplane");
    expect(sheet.getAllByRole("switch").map((s) => s.getAttribute("aria-label"))).toEqual([
      "Airplane cabin, Beijing to Moscow",
      "Airplane cabin, Airbus A330-300",
    ]);

    await user.clear(sheet.getByRole("searchbox", { name: "Search sounds" }));
    await user.type(sheet.getByRole("searchbox", { name: "Search sounds" }), "zzz");
    expect(sheet.getByText("No sounds match “zzz”.")).toBeInTheDocument();
  });

  it("searches every category, whichever one was open", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(
      within(nightGroup()).getByRole("button", { name: /more Crickets and night insects/ }),
    );
    const sheet = within(browser());

    await user.type(sheet.getByRole("searchbox", { name: "Search sounds" }), "airplane");
    expect(sheet.getAllByRole("switch")).toHaveLength(2);

    await user.click(sheet.getByRole("button", { name: /^Night \d+$/ })); // narrows it again
    expect(sheet.queryAllByRole("switch")).toHaveLength(0);
  });

  it("closes on a tap outside the sheet, and starts the next search empty", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const open = () =>
      user.click(screen.getByRole("button", { name: `Browse all ${SOUNDS.length}` }));
    await open();
    await user.type(screen.getByRole("searchbox", { name: "Search sounds" }), "airplane");

    fireEvent.click(browser()); // the dialog element itself is the backdrop
    expect(screen.queryByRole("dialog")).toBeNull();

    await open();
    expect(screen.getByRole("searchbox", { name: "Search sounds" })).toHaveValue("");
  });

  it("stars a sound onto the main screen and remembers it", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness />);
    await user.click(screen.getByRole("button", { name: `Browse all ${SOUNDS.length}` }));
    const star = within(browser()).getByRole("button", {
      name: "Show Night in a field on the main screen",
    });
    expect(star).toHaveAttribute("aria-pressed", "false");

    await user.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(
      within(nightGroup()).getByRole("button", { name: "Night in a field" }),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STARS_STORAGE_KEY))).toEqual({
      "crickets-night-field": true,
    });

    unmount();
    render(<Harness />);
    expect(
      within(nightGroup()).getByRole("button", { name: "Night in a field" }),
    ).toBeInTheDocument();
  });

  it("un-stars a curated pick", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: `Browse all ${SOUNDS.length}` }));
    await user.click(
      within(browser()).getByRole("button", {
        name: "Show Summer night in Georgia on the main screen",
      }),
    );
    expect(
      within(nightGroup()).queryByRole("button", { name: "Summer night in Georgia" }),
    ).toBeNull();
  });
});
