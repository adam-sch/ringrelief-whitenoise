import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { DRIFT_SHAPE } from "@/lib/audio/constants";
import { DriftPanel } from "./DriftPanel";

function Harness() {
  const [on, setOn] = useState(false);
  const [shape, setShape] = useState(DRIFT_SHAPE);
  return (
    <DriftPanel
      open
      onClose={() => {}}
      on={on}
      onToggle={setOn}
      shape={shape}
      onShapeChange={(change) => setShape((current) => ({ ...current, ...change }))}
    />
  );
}

describe("DriftPanel", () => {
  it("shapes the drift only while it is on, and goes back to the original", () => {
    render(<Harness />);
    expect(screen.queryByRole("slider")).toBeNull();

    fireEvent.click(screen.getByRole("switch", { name: "Gentle drift" }));
    const often = screen.getByRole("slider", { name: "How often" });
    expect(often).toHaveAttribute("aria-valuetext", "Every 8 s");
    const original = () => screen.queryByRole("button", { name: "Back to the original drift" });
    expect(original()).toBeNull();

    fireEvent.keyDown(often, { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("slider", { name: "Side to side" }), { key: "ArrowRight" });
    expect(often).toHaveAttribute("aria-valuetext", "Every 9 s");
    expect(screen.getByText("Up to 5%")).toBeInTheDocument();

    fireEvent.click(original());
    expect(often).toHaveAttribute("aria-valuetext", "Every 8 s");
    expect(original()).toBeNull();
  });
});
