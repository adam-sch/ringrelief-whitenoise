import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FADE_DURATION_MS } from "@/lib/audio/constants";
import {
  FakeAudioContext,
  FakeAudioWorkletNode,
  FakeMediaElement,
  withMediaStream,
} from "@/lib/audio/testing/fake-audio-context";
import Mixer from "./Mixer";
import { createInitialState, mixerReducer } from "./mixer-state";
import { STORAGE_KEY, toMix } from "./mixer-storage";
import { encodeMixFragment } from "./share-link";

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
    expect(screen.queryByRole("region", { name: "Pink noise" })).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(
      within(soundSection("Pink noise")).getByRole("slider", { name: "Volume" }),
    ).toHaveAttribute("aria-valuetext", "50%");

    await user.click(screen.getByRole("button", { name: "Turn off Pink noise" }));

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("region", { name: "Pink noise" })).not.toBeInTheDocument();
  });

  it("nudges balance in steps and snaps it to center", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pink noise" }));
    const pink = within(soundSection("Pink noise"));
    const balance = pink.getByRole("slider", { name: "Balance" });

    await user.click(pink.getByRole("button", { name: "Move balance left" }));
    await user.click(pink.getByRole("button", { name: "Move balance left" }));
    expect(balance).toHaveAttribute("aria-valuetext", "20% left");

    act(() => {
      fireEvent.change(balance, { target: { value: "3" } });
    });
    expect(balance).toHaveAttribute("aria-valuetext", "Center");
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

  it("shows Play again when the browser interrupts the audio", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();

    act(() => {
      contexts[0].simulateStateChange("interrupted");
    });

    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  describe("when a call interrupts playback", () => {
    /** @type {FakeMediaElement} */
    let element;
    let user;

    beforeEach(async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      element = new FakeMediaElement();
      vi.stubGlobal(
        "Audio",
        class {
          constructor() {
            return element;
          }
        },
      );
      const PlainContext = globalThis.AudioContext;
      vi.stubGlobal(
        "AudioContext",
        class extends PlainContext {
          constructor() {
            super();
            withMediaStream(this);
          }
        },
      );
      user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<Mixer />);
      await user.click(screen.getByRole("button", { name: "Play" }));
      await user.click(screen.getByRole("button", { name: "Stop after 15 minutes" }));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    /** Long enough for the fade-out and the suspend after it. */
    const interrupt = () =>
      act(async () => {
        element.simulateExternalPause();
        await vi.advanceTimersByTimeAsync(FADE_DURATION_MS);
      });
    const endInterruption = () => act(async () => element.simulateExternalPlay());

    it("keeps the sleep timer and resumes by itself afterwards", async () => {
      await interrupt();
      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
      expect(screen.getByRole("timer")).toBeInTheDocument();
      expect(contexts[0].state).toBe("suspended");

      await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
      await endInterruption();

      expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
      expect(contexts[0].state).toBe("running");
      // The fade is planned again for the same end time, now about 10 minutes away.
      const fadeGain = contexts[0].gains[1].gain;
      expect(fadeGain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(540, -1), 12);
    });

    it("stays paused if the sleep timer ran out meanwhile", async () => {
      await interrupt();
      await act(() => vi.advanceTimersByTimeAsync(16 * 60_000));
      expect(screen.queryByRole("timer")).not.toBeInTheDocument();

      await endInterruption();

      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
      expect(contexts[0].state).toBe("suspended");
    });

    it("goes by the clock when the page's timers were held back", async () => {
      await interrupt();
      vi.setSystemTime(Date.now() + 16 * 60_000); // the timer callback hasn't run

      await endInterruption();
      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
      expect(contexts[0].state).toBe("suspended");
    });

    it("plays on request even though the sleep timer has run out", async () => {
      await interrupt();
      vi.setSystemTime(Date.now() + 16 * 60_000);

      await user.click(screen.getByRole("button", { name: "Play" }));
      await act(() => vi.advanceTimersByTimeAsync(1000));

      expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
      expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    });

    it("stays paused after a deliberate pause", async () => {
      await interrupt();
      await user.click(screen.getByRole("button", { name: "Play" }));
      await user.click(await screen.findByRole("button", { name: "Pause" }));
      await act(() => vi.advanceTimersByTimeAsync(FADE_DURATION_MS));

      await endInterruption();

      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
      expect(element.paused).toBe(true);
    });

    it("lets a lock-screen pause during the interruption stop it from resuming", async () => {
      cleanup();
      const handlers = {};
      vi.stubGlobal("navigator", {
        mediaSession: { setActionHandler: (action, handler) => (handlers[action] = handler) },
      });
      render(<Mixer />);
      await user.click(screen.getByRole("button", { name: "Play" }));
      await screen.findByRole("button", { name: "Pause" });
      await interrupt();
      act(() => handlers.pause());

      await endInterruption();

      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
      expect(element.paused).toBe(true);
    });
  });

  it("applies volume changes to the playing engine", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Brown noise" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    // generator → filter stage → tone shelves → channel gain
    const [context] = contexts;
    const highShelf = context.filters.find((node) => node.type === "highshelf");
    const driftGain = context.gains.find((gain) => highShelf.isConnectedTo(gain));
    const channelGain = context.gains.find((gain) => driftGain.isConnectedTo(gain));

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
      "Removes the sound around the filter frequency.",
    );
    expect(noise.getByRole("slider", { name: "Filter frequency" })).toHaveAttribute(
      "aria-valuetext",
      "1000 Hz",
    );
    await waitFor(() => expect(filter.type).toBe("notch"));
    const [stageInput] = context.workletNodes[0].connections;
    expect(stageInput.isConnectedTo(filter)).toBe(true);

    await user.click(noise.getByRole("button", { name: "Raise pitch by 10 cents" }));
    expect(filter.frequency.value).toBeCloseTo(1005.8, 1);

    expect(noise.getByRole("radio", { name: "Medium" })).toBeChecked();
    expect(filter.Q.value).toBe(1);
    await user.click(noise.getByRole("radio", { name: "Narrow" }));
    expect(filter.Q.setTargetAtTime).toHaveBeenLastCalledWith(4, 0, expect.any(Number));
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
    fireEvent(window, new Event("pagehide")); // saves at once
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).masterBalance).toBe(0.45);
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

  describe("maximum volume", () => {
    const masterSlider = () => screen.getByRole("slider", { name: "Master volume" });
    const setMaster = (percent) =>
      act(() => {
        fireEvent.change(masterSlider(), { target: { value: String(percent) } });
      });

    it("is off by default; once set, the master slider can't go above it", async () => {
      const user = userEvent.setup();
      render(<Mixer />);
      expect(masterSlider()).toHaveAttribute("max", "100");
      setMaster(40);

      await user.click(screen.getByRole("button", { name: "Set 40% as maximum volume" }));

      expect(screen.getByText("Maximum volume: 40%")).toBeInTheDocument();
      expect(masterSlider()).toHaveAttribute("max", "40");
      setMaster(90);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "40%");
      setMaster(30);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "30%");

      await user.click(screen.getByRole("button", { name: "Remove maximum" }));
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "30%");
      setMaster(90);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "90%");
    });

    it("is remembered on the device but never saved with the mix", async () => {
      const user = userEvent.setup();
      const { unmount } = render(<Mixer />);
      await user.click(screen.getByRole("button", { name: "Set 50% as maximum volume" }));
      expect(localStorage.getItem("ringrelief:volume-cap:v1")).toBe("0.5");
      fireEvent.change(masterSlider(), { target: { value: "40" } });
      fireEvent(window, new Event("pagehide")); // saves at once
      expect(Object.keys(JSON.parse(localStorage.getItem(STORAGE_KEY))).sort()).toEqual([
        "drift",
        "driftShape",
        "masterBalance",
        "masterVolume",
        "sounds",
      ]);

      unmount();
      render(<Mixer />);
      expect(screen.getByText("Maximum volume: 50%")).toBeInTheDocument();
    });

    it("says so when the maximum can't be saved", async () => {
      const user = userEvent.setup();
      render(<Mixer />);
      const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("full");
      });
      await user.click(screen.getByRole("button", { name: /as maximum volume/ }));
      setItem.mockRestore();
      expect(screen.getByRole("alert")).toHaveTextContent("Not saved");
    });

    it("holds playback to the maximum, and removing it doesn't make it louder", async () => {
      localStorage.setItem("ringrelief:volume-cap:v1", "0.2");
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ masterVolume: 1 }));
      const user = userEvent.setup();
      render(<Mixer />);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "20%");
      await user.click(screen.getByRole("button", { name: "Play" }));
      await screen.findByRole("button", { name: "Pause" });
      const master = contexts[0].gains[0].gain;
      expect(master.value).toBeCloseTo(0.2 ** 3);

      await user.click(screen.getByRole("button", { name: "Remove maximum" }));

      expect(master.value).toBeCloseTo(0.2 ** 3);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "20%");
    });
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
    // Pressing Play is how to try that again.
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("tries again on request after an error, and lets it be dismissed", async () => {
    const fetch = vi.fn(async () => Promise.reject(new Error("no connection")));
    vi.stubGlobal("fetch", fetch);
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Steady spring rain in a city" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Playback" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Pause" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    await user.click(screen.getByRole("button", { name: "Steady spring rain in a city" }));
    await user.click(screen.getByRole("button", { name: "Steady spring rain in a city" }));
    await screen.findByRole("alert");
    fetch.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await waitFor(() => expect(contexts[0].bufferSources).toHaveLength(1));
  });

  it("tries a recording that failed to load again once back online", async () => {
    const fetch = vi.fn(async () => Promise.reject(new Error("no connection")));
    vi.stubGlobal("fetch", fetch);
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Steady spring rain in a city" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Steady spring rain in a city could not be loaded: no connection",
    );
    expect(contexts[0].bufferSources).toHaveLength(0);

    fetch.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => expect(contexts[0].bufferSources).toHaveLength(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("online")); // nothing left to retry
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("plays a tone at its stored volume, however new tones start", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ sounds: { tone: { enabled: true, volume: 0.5 } } }),
    );
    const user = userEvent.setup();
    render(<Mixer />);
    expect(
      within(soundSection("Pure tone")).getByRole("slider", { name: "Volume" }),
    ).toHaveAttribute("aria-valuetext", "50%");

    await user.click(screen.getByRole("button", { name: "Play" }));
    await screen.findByRole("button", { name: "Pause" });

    // oscillator → drift → channel gain, with no level change of its own on the way
    const [oscillator] = contexts[0].oscillators;
    const [drift] = oscillator.connections;
    const [channelGain] = drift.connections;
    expect(drift.gain.value).toBe(1);
    expect(channelGain.gain.value).toBeCloseTo(0.125);
  });

  it("shows an error thrown while the engine is being updated", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Play" }));
    contexts[0].createOscillator = () => {
      throw new Error("no more nodes");
    };

    await user.click(screen.getByRole("button", { name: "Pure tone" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Audio playback failed: no more nodes",
    );
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("shifts a recording's pitch and tilts its tone", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Steady spring rain in a city" }));
    const rain = within(soundSection("Steady spring rain in a city"));

    await user.click(rain.getByText("Shape the sound"));
    await user.click(
      rain.getByRole("button", { name: "Raise Steady spring rain in a city by a semitone" }),
    );
    await user.click(
      rain.getByRole("button", { name: "Raise Steady spring rain in a city by a semitone" }),
    );
    expect(rain.getByRole("slider", { name: "Pitch shift" })).toHaveAttribute(
      "aria-valuetext",
      "+2 semitones",
    );

    const tone = rain.getByRole("slider", { name: "Tone" });
    act(() => {
      fireEvent.change(tone, { target: { value: "-40" } });
    });
    expect(tone).toHaveAttribute("aria-valuetext", "40% darker");

    await user.click(rain.getByRole("button", { name: "Reset shape" }));
    expect(tone).toHaveAttribute("aria-valuetext", "Neutral");
    expect(rain.getByRole("slider", { name: "Pitch shift" })).toHaveAttribute(
      "aria-valuetext",
      "Original",
    );
  });

  it("offers tone but not pitch shift on generated noise", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pink noise" }));
    const pink = within(soundSection("Pink noise"));

    expect(pink.getByRole("slider", { name: "Tone" })).toBeInTheDocument();
    expect(pink.queryByRole("slider", { name: "Pitch shift" })).not.toBeInTheDocument();
  });

  it("finds the pitch of a ringing by higher / lower answers", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pure tone" }));
    const tone = within(soundSection("Pure tone"));
    const pitch = () => tone.getByRole("slider", { name: "Pitch" });

    await user.click(tone.getByText("Find my pitch"));
    await user.click(tone.getByRole("button", { name: "Start" }));
    expect(pitch()).toHaveAttribute("aria-valuetext", "1414 Hz");

    await user.click(tone.getByRole("button", { name: "Ringing is higher" }));
    expect(pitch()).toHaveAttribute("aria-valuetext", "4757 Hz");
    await user.click(tone.getByRole("button", { name: "Sounds the same" }));

    expect(tone.getByText(/Closest match/)).toHaveTextContent("4757 Hz");
    await user.click(tone.getByRole("button", { name: "Try an octave lower" }));
    expect(pitch()).toHaveAttribute("aria-valuetext", "2379 Hz");
  });

  it("goes back to the tone before a wrong answer", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pure tone" }));
    const tone = within(soundSection("Pure tone"));
    const pitch = () => tone.getByRole("slider", { name: "Pitch" });
    await user.click(tone.getByText("Find my pitch"));
    await user.click(tone.getByRole("button", { name: "Start" }));
    expect(tone.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();

    await user.click(tone.getByRole("button", { name: "Ringing is higher" }));
    await user.click(tone.getByRole("button", { name: "Ringing is lower" }));
    await user.click(tone.getByRole("button", { name: "Back" }));
    expect(pitch()).toHaveAttribute("aria-valuetext", "4757 Hz");
    await user.click(tone.getByRole("button", { name: "Back" }));
    expect(pitch()).toHaveAttribute("aria-valuetext", "1414 Hz");
    expect(tone.getByText(/^Step 1 of/)).toBeInTheDocument();
  });

  it("turns off one sound per double tap, and keeps focus nearby", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pink noise" }));
    await user.click(screen.getByRole("button", { name: "White noise" }));

    // The second tap lands on the card that moved up.
    fireEvent.click(screen.getByRole("button", { name: "Turn off White noise" }), { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Turn off Pink noise" }), { detail: 2 });

    expect(screen.getByRole("heading", { name: "On now (1)" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Turn off Pink noise" })).toBeInTheDocument();
  });

  it("offers a mix shared in the link, then clears it from the address", async () => {
    const user = userEvent.setup();
    let state = createInitialState();
    state = mixerReducer(state, { type: "toggleSound", id: "brown-noise" });
    window.history.replaceState(null, "", "/" + encodeMixFragment(toMix(state)));
    render(<Mixer />);

    expect(window.location.hash).toBe("");
    const shared = within(screen.getByRole("region", { name: "Shared mix" }));
    await user.click(shared.getByRole("button", { name: "Load it" }));

    expect(screen.getByRole("button", { name: "Brown noise" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("region", { name: "Shared mix" })).not.toBeInTheDocument();
  });

  it("copies a link to the current mix", async () => {
    const user = userEvent.setup();
    render(<Mixer />);
    await user.click(screen.getByRole("button", { name: "Pink noise" }));

    await user.click(screen.getByRole("button", { name: "Copy link to current mix" }));

    const copied = await navigator.clipboard.readText();
    expect(copied).toMatch(/#mix=/);
    expect(screen.getByText(/Link copied/)).toBeInTheDocument();
  });

  describe("Claude's corner", () => {
    it("notches the other sounds at the tone's pitch", async () => {
      const user = userEvent.setup();
      render(<Mixer />);
      await user.click(screen.getByRole("button", { name: "Pure tone" }));
      expect(screen.queryByRole("button", { name: /Notch other sounds/ })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Pink noise" }));

      await user.click(screen.getByRole("button", { name: "Notch other sounds at 1000 Hz" }));

      const pink = within(soundSection("Pink noise"));
      expect(pink.getByRole("radio", { name: "Notch" })).toBeChecked();
      expect(pink.getByRole("slider", { name: "Filter frequency" })).toHaveAttribute(
        "aria-valuetext",
        "1000 Hz",
      );
    });

    it("saves, loads, and deletes mixes", async () => {
      const user = userEvent.setup();
      render(<Mixer />);
      await user.click(screen.getByRole("button", { name: "Pink noise" }));
      await user.type(screen.getByRole("textbox", { name: "Mix name" }), "Bedtime");
      await user.click(screen.getByRole("button", { name: "Save current mix" }));

      await user.click(screen.getByRole("button", { name: "Turn off Pink noise" }));
      await user.click(screen.getByRole("button", { name: "Load Bedtime" }));
      expect(screen.getByRole("button", { name: "Pink noise" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await user.click(screen.getByRole("button", { name: "Delete Bedtime" }));
      expect(screen.queryByRole("button", { name: "Load Bedtime" })).not.toBeInTheDocument();
    });

    it("toggles playback with the space bar, but not while a control has focus", async () => {
      const user = userEvent.setup();
      render(<Mixer />);

      await user.keyboard(" ");
      expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();

      screen.getByRole("slider", { name: "Master volume" }).focus();
      await user.keyboard(" ");
      expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    });

    it("saves gentle drift with the mix", async () => {
      const user = userEvent.setup();
      render(<Mixer />);

      await user.click(screen.getByRole("checkbox", { name: "Gentle drift" }));

      fireEvent(window, new Event("pagehide")); // saves at once
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).drift).toBe(true);
    });

    it("shapes the drift only while it is on, and goes back to the original", async () => {
      const user = userEvent.setup();
      render(<Mixer />);
      const drift = within(screen.getByRole("region", { name: "Gentle drift" }));
      expect(drift.queryByRole("slider")).not.toBeInTheDocument();

      await user.click(drift.getByRole("checkbox", { name: "Gentle drift" }));
      const depth = drift.getByRole("slider", { name: "How far" });
      const pace = drift.getByRole("slider", { name: "How often" });
      const sides = drift.getByRole("slider", { name: "Side to side" });
      const values = () => [depth, pace, sides].map((s) => s.getAttribute("aria-valuetext"));
      const original = ["−4 to +1 dB", "Every 8 s", "Off"];
      expect(values()).toEqual(original);

      fireEvent.change(depth, { target: { value: "150" } });
      fireEvent.change(pace, { target: { value: "20" } });
      fireEvent.change(sides, { target: { value: "30" } });
      expect(values()).toEqual(["−6 to +1 dB", "Every 20 s", "Up to 30%"]);

      await user.click(drift.getByRole("button", { name: "Back to the original drift" }));
      expect(values()).toEqual(original);
    });

    it("can keep a sound steady while the others drift", async () => {
      const user = userEvent.setup();
      render(<Mixer />);
      await user.click(screen.getByRole("button", { name: "Pink noise" }));
      const name = "Keep steady while the others drift";
      expect(screen.queryByRole("checkbox", { name })).not.toBeInTheDocument();

      await user.click(screen.getByRole("checkbox", { name: "Gentle drift" }));
      await user.click(screen.getByRole("checkbox", { name }));

      fireEvent(window, new Event("pagehide")); // saves at once
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      expect(saved.sounds["pink-noise"].steady).toBe(true);
      expect(saved.sounds["white-noise"].steady).toBe(false);
    });

    it("fades out and pauses when the sleep timer ends", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        render(<Mixer />);
        await user.click(screen.getByRole("button", { name: "Play" }));
        await user.click(screen.getByRole("button", { name: "Stop after 15 minutes" }));
        expect(screen.getByRole("timer")).toHaveTextContent("Stops in 15:00");
        const fadeGain = contexts[0].gains[1].gain;
        // Scheduled at once on the audio clock, to start 14 minutes from now.
        expect(fadeGain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(840, 0), 12);

        act(() => vi.advanceTimersByTime(14 * 60_000));

        act(() => vi.advanceTimersByTime(60_000));
        expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
        expect(screen.queryByRole("timer")).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
