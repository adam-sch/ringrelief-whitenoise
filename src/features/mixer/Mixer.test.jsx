import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext, FakeAudioWorkletNode } from "@/lib/audio/testing/fake-audio-context";
import { SOUNDS } from "@/data/sounds";
import Mixer from "./Mixer";
import { STORAGE_KEY } from "./mixer-storage";

/**
 * Drives the real Mixer → useMixer → engine stack; only Web Audio itself is faked.
 */
describe("Mixer", () => {
  /** @type {FakeAudioContext[]} */
  let contexts;

  beforeEach(() => {
    contexts = [];
    vi.stubGlobal(
      "AudioContext",
      class extends FakeAudioContext {
        constructor() {
          super();
          contexts.push(this);
        }
      },
    );
    vi.stubGlobal("AudioWorkletNode", FakeAudioWorkletNode);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const soundSection = (name) => screen.getByRole("region", { name });

  it("does not create audio until Play is pressed", async () => {
    const user = userEvent.setup();
    render(<Mixer />);

    await user.click(screen.getByRole("button", { name: "White noise" }));
    expect(contexts).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Play" }));

    expect(contexts).toHaveLength(1);
    expect(contexts[0].resume).toHaveBeenCalled();
    expect(contexts[0].workletNodes).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("toggles a sound and shows its controls while it's on", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    const toggle = screen.getByRole("button", { name: "Pink noise" });

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(within(soundSection("Pink noise")).queryByRole("slider")).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(
      within(soundSection("Pink noise")).getByRole("slider", { name: "Volume" }),
    ).toHaveAttribute("aria-valuetext", "50%");
  });

  it("fine-tunes and types the tone frequency", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pure tone" }));
    const tone = within(soundSection("Pure tone"));
    const pitchSlider = () => tone.getByRole("slider", { name: "Pitch" });
    // Re-queried each time: the field remounts (via its key) when the frequency changes.
    const frequencyField = () => tone.getByRole("spinbutton", { name: "Frequency in hertz" });

    await user.click(tone.getByRole("button", { name: "Raise pitch by 10 cents" }));
    expect(pitchSlider()).toHaveAttribute("aria-valuetext", "1006 Hz");

    await user.clear(frequencyField());
    await user.type(frequencyField(), "6000{Enter}");
    expect(pitchSlider()).toHaveAttribute("aria-valuetext", "6000 Hz");
  });

  it("clamps a typed frequency to the allowed range", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pure tone" }));
    const tone = within(soundSection("Pure tone"));

    await user.clear(tone.getByRole("spinbutton", { name: "Frequency in hertz" }));
    await user.type(tone.getByRole("spinbutton", { name: "Frequency in hertz" }), "50000{Enter}");

    expect(tone.getByRole("spinbutton", { name: "Frequency in hertz" })).toHaveValue(16_000);
  });

  it("applies volume changes to the playing engine", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Brown noise" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    // generator → source output gain → channel gain
    const [context] = contexts;
    const sourceOutput = context.gains.find((gain) => context.workletNodes[0].isConnectedTo(gain));
    const channelGain = context.gains.find((gain) => sourceOutput.isConnectedTo(gain));

    const slider = within(soundSection("Brown noise")).getByRole("slider", { name: "Volume" });
    act(() => {
      fireEvent.change(slider, { target: { value: "100" } });
    });

    expect(slider).toHaveAttribute("aria-valuetext", "100%");
    expect(channelGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, expect.any(Number));
  });

  it("tunes a noise sound with a band-pass or notch filter", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "White noise" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    const noise = within(soundSection("White noise"));
    const [context] = contexts;
    const [filter] = context.filters;

    expect(noise.getByRole("radio", { name: "Off" })).toBeChecked();
    expect(noise.queryByRole("slider", { name: "Filter frequency" })).not.toBeInTheDocument();

    await user.click(noise.getByRole("radio", { name: "Notch" }));

    expect(noise.getByRole("group", { name: "Filter" })).toHaveAccessibleDescription(
      "Removes the noise around the filter frequency.",
    );
    expect(noise.getByRole("slider", { name: "Filter frequency" })).toHaveAttribute(
      "aria-valuetext",
      "1000 Hz",
    );
    expect(filter.type).toBe("notch");
    expect(context.workletNodes[0].isConnectedTo(filter)).toBe(true);

    await user.click(noise.getByRole("button", { name: "Raise pitch by 10 cents" }));
    expect(filter.frequency.value).toBeCloseTo(1005.8, 1);
  });

  it("sets and re-centers balance for a sound and the master", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pink noise" }));
    const pink = within(soundSection("Pink noise"));
    const balance = pink.getByRole("slider", { name: "Balance" });
    const center = pink.getByRole("button", { name: "Center balance" });

    expect(balance).toHaveAttribute("aria-valuetext", "Center");
    expect(center).toBeDisabled();

    act(() => {
      fireEvent.change(balance, { target: { value: "-30" } });
    });
    expect(balance).toHaveAttribute("aria-valuetext", "30% left");
    expect(center).toBeEnabled();

    await user.click(center);
    expect(balance).toHaveAttribute("aria-valuetext", "Center");

    const master = screen.getByRole("slider", { name: "Master balance" });
    act(() => {
      fireEvent.change(master, { target: { value: "45" } });
    });
    expect(master).toHaveAttribute("aria-valuetext", "45% right");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).masterBalance).toBe(0.45);
  });

  it("groups sounds by category and plays ambient presets through their generator", async () => {
    const user = userEvent.setup();
    render(<Mixer />);

    expect(screen.getByRole("heading", { level: 2, name: "Rain" })).toBeInTheDocument();
    const rain = within(screen.getByRole("region", { name: "Rain" }));
    await user.click(rain.getByRole("button", { name: "Rain on a tent" }));
    await user.click(screen.getByRole("button", { name: "Play" }));

    const [generator] = contexts[0].workletNodes;
    expect(generator.name).toBe("rain-processor");
    expect(generator.options.processorOptions).toBe(
      SOUNDS.find((sound) => sound.id === "rain-tent").options,
    );
    expect(
      within(soundSection("Rain on a tent")).getByRole("radio", { name: "Band-pass" }),
    ).toBeInTheDocument();
  });

  it("restores saved settings, paused", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        masterVolume: 0.25,
        sounds: { "pink-noise": { enabled: true, volume: 0.4 } },
      }),
    );

    render(<Mixer />);

    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Master volume" })).toHaveAttribute(
      "aria-valuetext",
      "25%",
    );
    expect(screen.getByRole("button", { name: "Pink noise" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("shows an error if audio can't start", async () => {
    vi.stubGlobal(
      "AudioContext",
      class extends FakeAudioContext {
        audioWorklet = { addModule: vi.fn(async () => Promise.reject(new Error("blocked"))) };
      },
    );
    const user = userEvent.setup();
    render(<Mixer />);

    await user.click(screen.getByRole("button", { name: "Play" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Audio could not start: blocked");
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });
});
