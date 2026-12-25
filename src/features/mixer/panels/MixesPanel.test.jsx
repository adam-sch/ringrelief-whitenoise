import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState, mixerReducer } from "../mixer-state";
import { toMix } from "../mixer-storage";
import { MixesPanel } from "./MixesPanel";

const pink = toMix(mixerReducer(createInitialState(), { type: "toggleSound", id: "pink-noise" }));

function renderPanel(props = {}) {
  const actions = {
    onClose: vi.fn(),
    onSave: vi.fn(),
    onLoad: vi.fn(),
    onDelete: vi.fn(),
    onUndo: vi.fn(),
    onBackup: vi.fn(() => "{}"),
    onRestore: vi.fn(),
  };
  render(
    <MixesPanel
      open
      mixes={[{ name: "Evening", mix: pink }]}
      current={null}
      {...actions}
      {...props}
    />,
  );
  return actions;
}

describe("MixesPanel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("saves under a name, and says when that replaces a mix", async () => {
    const user = userEvent.setup();
    const { onSave } = renderPanel();
    expect(screen.getByRole("button", { name: "Save current mix" })).toBeDisabled();
    await user.type(screen.getByLabelText("Mix name"), "evening");
    await user.click(screen.getByRole("button", { name: "Replace" }));
    expect(onSave).toHaveBeenCalledWith("evening");
    expect(screen.getByLabelText("Mix name")).toHaveValue("");
  });

  it("names the sounds of each mix, and loads and deletes it", async () => {
    const user = userEvent.setup();
    const { onLoad, onDelete } = renderPanel({ current: "Evening" });
    expect(screen.getByText("Pink noise")).toBeInTheDocument();
    const load = screen.getByRole("button", { name: "Load Evening" });
    expect(load).toHaveAttribute("aria-current", "true");
    await user.click(load);
    await user.click(screen.getByRole("button", { name: "Delete Evening" }));
    expect(onLoad).toHaveBeenCalledWith("Evening");
    expect(onDelete).toHaveBeenCalledWith("Evening");
  });

  it("offers to undo a delete, also of the only mix", async () => {
    const user = userEvent.setup();
    const { onUndo } = renderPanel({
      mixes: [],
      recent: {
        kind: "deleted",
        source: "saved",
        name: "Evening",
        missing: 0,
        undo: { entry: { name: "Evening", mix: pink }, index: 0, mixName: null },
      },
    });
    expect(screen.getByRole("status")).toHaveTextContent("Deleted Evening.");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalled();
  });

  it("leaves the list where it is when a mix is loaded or deleted", () => {
    const mixes = ["A", "B", "C"].map((name) => ({ name, mix: pink }));
    const undo = { mix: pink, mixName: null };
    const recent = { kind: "loaded", source: "saved", name: "B", missing: 0, undo };
    renderPanel({ mixes, current: "B", recent });
    const list = screen.getAllByRole("list").at(-1);
    expect(list.children).toHaveLength(3);
    expect(list).not.toContainElement(screen.getByRole("status"));
    cleanup();

    const entry = { name: "B", mix: pink };
    const deleted = { ...recent, kind: "deleted", undo: { entry, index: 1, mixName: null } };
    renderPanel({ mixes: [mixes[0], mixes[2]], recent: deleted });
    const rows = [...screen.getAllByRole("list").at(-1).children];
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContainElement(screen.getByRole("button", { name: "Undo" }));
    expect(rows[2]).toHaveTextContent("C");
  });

  it("shows the link when it can't be copied", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("blocked"));
    renderPanel({ getShareUrl: () => "https://example.com/#mix=abc" });
    await user.click(screen.getByRole("button", { name: "Copy link to current mix" }));
    expect(await screen.findByLabelText("Copy this link:")).toHaveValue(
      "https://example.com/#mix=abc",
    );
  });
});
