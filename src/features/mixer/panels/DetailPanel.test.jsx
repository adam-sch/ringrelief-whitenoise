import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { createInitialState, defaultSoundSettings } from "../mixer-state";
import { fakeBind } from "../testing/fake-bind";
import { DetailPanel } from "./DetailPanel";

/** @param {{ id: string, open?: boolean, initial?: object }} props */
function Harness({ id, open = true, initial, ...props }) {
  const sound = SOUNDS.find((s) => s.id === id);
  const [settings, setSettings] = useState({ ...defaultSoundSettings(sound), ...initial });
  const change = (key) => (value) => setSettings((current) => ({ ...current, [key]: value }));
  const start = createInitialState();
  const state = { ...start, sounds: { ...start.sounds, [id]: settings } };
  return (
    <>
      <p role="note">{Math.round(settings.frequency)}</p>
      <DetailPanel
        open={open}
        onClose={() => {}}
        sound={sound}
        settings={settings}
        bind={(facet) => fakeBind(id, facet, { state })}
        onFilterChange={change("filter")}
        onWidthChange={change("width")}
        onFrequencyChange={change("frequency")}
        onSteadyChange={change("steady")}
        onReset={() => setSettings((current) => ({ ...current, tone: 0, shift: 0 }))}
        playing
        starred={false}
        onStarToggle={() => {}}
        onPower={() => {}}
        {...props}
      />
    </>
  );
}

const recording = SOUNDS.find((sound) => sound.kind === "recording").id;
const button = (name) => screen.getByRole("button", { name });
const { label } = SOUNDS.find((sound) => sound.id === recording);
const bar = (name) => screen.queryByRole("slider", { name });

describe("DetailPanel", () => {
  it("chooses a filter, then offers its frequency", async () => {
    const user = userEvent.setup();
    render(<Harness id="pink-noise" />);
    expect(screen.queryByRole("radio", { name: "Medium" })).toBeNull();
    expect(bar("Pink noise filter")).toBeNull();

    await user.click(screen.getByRole("radio", { name: "Notch" }));
    expect(bar("Pink noise filter")).toHaveAttribute("aria-valuetext", "1000 Hz");
    expect(screen.getByRole("group", { name: "Filter" })).toHaveAccessibleDescription(
      "Removes the sound around the filter frequency.",
    );
    await user.click(screen.getByRole("radio", { name: "Wide" }));
    expect(screen.getByRole("radio", { name: "Wide" })).toBeChecked();
  });

  it("offers a pitch shift for recordings only, and resets the shape", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness id="pink-noise" />);
    expect(bar(/pitch shift$/)).toBeNull();
    unmount();

    render(<Harness id={recording} initial={{ tone: -0.4, shift: 3 }} />);
    expect(bar(`${label} tone`)).toHaveAttribute("aria-valuetext", "40% darker");
    const shift = bar(`${label} pitch shift`);
    expect(shift).toHaveAttribute("aria-valuetext", "+3 semitones");
    expect(shift).toHaveAccessibleDescription("Higher also plays faster; lower plays slower.");
    await user.click(button("Reset shape"));
    expect(shift).toHaveAttribute("aria-valuetext", "Original");
    expect(screen.queryByRole("button", { name: "Reset shape" })).toBeNull();
  });

  it("has the star, the credit and the way to turn it off", async () => {
    const user = userEvent.setup();
    const onStarToggle = vi.fn();
    const onPower = vi.fn();
    const initial = { enabled: true };
    render(<Harness id={recording} {...{ initial, onStarToggle, onPower }} />);
    const { credit } = SOUNDS.find((sound) => sound.id === recording);
    expect(screen.getByRole("link", { name: `“${credit.title}”` })).toHaveAttribute(
      "href",
      credit.url,
    );
    await user.click(button(`Star ${label}`));
    expect(onStarToggle).toHaveBeenCalledOnce();
    await user.click(button(`Turn off ${label}`));
    expect(onPower).toHaveBeenCalledOnce();
  });

  it("stops at the highest pitch without a step that changes nothing", async () => {
    const onFrequencyChange = vi.fn();
    render(
      <Harness id="tone" initial={{ frequency: 16_000 }} onFrequencyChange={onFrequencyChange} />,
    );
    await userEvent.click(button("Raise pitch by 10 cents"));
    expect(onFrequencyChange).not.toHaveBeenCalled();
  });

  it("fine-tunes, types and clamps a frequency", async () => {
    const user = userEvent.setup();
    render(<Harness id="tone" />);
    const field = () => screen.getByRole("spinbutton", { name: "Frequency in hertz" });
    await user.click(button("Raise pitch by 10 cents"));
    expect(field()).toHaveValue(1006);
    await user.clear(field());
    await user.type(field(), "5000{Enter}");
    expect(field()).toHaveValue(5000);
    await user.clear(field());
    await user.type(field(), "99999{Enter}");
    expect(field()).toHaveValue(16_000);
  });

  it("does not round a finer frequency when the field is only visited", async () => {
    const onFrequencyChange = vi.fn();
    render(
      <Harness id="tone" initial={{ frequency: 1000.4 }} onFrequencyChange={onFrequencyChange} />,
    );
    fireEvent.blur(screen.getByRole("spinbutton"));
    expect(onFrequencyChange).not.toHaveBeenCalled();
  });

  it("finds the pitch of a ringing by higher / lower answers, and goes back", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness id="tone" />);
    const hz = () => Number(screen.getByRole("note").textContent);
    await user.click(button("Start"));
    expect(hz()).toBe(1414);
    await user.click(button("Ringing is higher"));
    expect(hz()).toBe(4757);

    // Closing the panel in between doesn't lose the answers.
    rerender(<Harness id="tone" open={false} />);
    rerender(<Harness id="tone" />);
    expect(screen.getByText(/Step 2 of 8/)).toBeInTheDocument();

    await user.click(button("Previous step"));
    expect(hz()).toBe(1414);
    await user.click(button("Sounds the same"));
    expect(screen.getByText(/Closest match/)).toHaveTextContent("1414 Hz");
    await user.click(button("Octave higher"));
    expect(hz()).toBe(2828);
    await user.click(button("Start over"));
    expect(button("Start")).toBeInTheDocument();
  });

  it("can keep a sound steady, and notch the others at the tone's pitch", async () => {
    const user = userEvent.setup();
    const onNotchOthers = vi.fn();
    const { rerender } = render(<Harness id="tone" onNotchOthers={onNotchOthers} />);
    const steady = screen.getByRole("switch", { name: "Keep steady while the others drift" });
    await user.click(steady);
    expect(steady).toBeChecked();
    await user.click(button("Notch other sounds at 1000 Hz"));
    expect(onNotchOthers).toHaveBeenCalled();

    rerender(<Harness id="tone" onSteadyChange={undefined} />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: /Notch/ })).toBeNull();
  });
});
