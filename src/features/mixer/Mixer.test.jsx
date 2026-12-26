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
import { MIXES_STORAGE_KEY } from "./saved-mixes";
import { encodeMixFragment } from "./share-link";
import { drag, mixerPage, TEST_WIDTH_PX } from "./testing/mixer-page";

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
    vi.restoreAllMocks();
  });

  const RAIN = "Steady spring rain in a city";
  const change = (slider, value) =>
    act(() => {
      fireEvent.change(slider, { target: { value: String(value) } });
    });
  const saved = () => {
    fireEvent(window, new Event("pagehide")); // saves at once
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  };
  const setUp = (stored) => {
    if (stored) localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    const user = userEvent.setup();
    render(<Mixer />);
    return { user, page: mixerPage(user) };
  };

  it("does not create audio until Play is pressed", async () => {
    const { page } = setUp();

    await page.toggle("White noise");
    expect(contexts).toHaveLength(0);

    await page.click("Play");

    expect(contexts).toHaveLength(1);
    expect(contexts[0].resume).toHaveBeenCalled();
    expect(contexts[0].workletNodes).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  describe("turning sounds on and off", () => {
    it("shows a sound as a bar while it's on, and takes it in hand", async () => {
      const { user, page } = setUp();
      expect(page.level("Pink noise")).toBeNull();

      await page.toggle("Pink noise");

      expect(page.level("Pink noise")).toHaveAttribute("aria-valuetext", "50.0%");
      expect(page.shown()).toEqual(["Pink noise", "50.0%"]);
      const sounds = await page.open("Sounds");
      await user.click(sounds.getByRole("button", { name: "Noise, on" }));
      const noise = within(screen.getByRole("dialog", { name: "Noise" }));
      expect(noise.getByRole("switch", { name: "Pink noise" })).toBeChecked();
    });

    it("keeps the row of a sound that was turned off, with the way back", async () => {
      const { page } = setUp();
      await page.toggle("Pink noise", "White noise");
      change(page.level("White noise"), 30);

      await page.turnOff("White noise");
      expect(saved().sounds["white-noise"].enabled).toBe(false);
      expect(page.level("White noise")).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(page.shown()).toEqual(["White noise", "Off"]);
      await page.click("Turn on White noise");
      expect(page.level("White noise")).toHaveAttribute("aria-valuetext", "30.0%");
      expect(page.shown()).toEqual(["White noise", "30.0%"]);

      // And with Undo at the foot.
      await page.turnOff("White noise");
      await page.click("Undo, turn on White noise");
      expect(page.isOn("White noise")).toBe(true);

      // Once the lists of sounds or mixes have been open, the row goes.
      await page.turnOff("White noise");
      await page.open("Saved mixes");
      await page.close();
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Turn on White noise" })).toBeNull(),
      );
      expect(page.isOn("Pink noise")).toBe(true);
    });

    it("turns off only the sound in hand on a double tap", async () => {
      const { user, page } = setUp();
      await page.toggle("Pink noise", "White noise");
      const detail = await page.more("White noise");
      const off = detail.getByRole("button", { name: "Turn off White noise" });
      await user.pointer({ target: off, keys: "[MouseLeft]" });
      // The second tap lands on what is there now: the way back, or another row.
      const on = screen.getByRole("button", { name: "Turn on White noise" });
      fireEvent.click(on, { detail: 2 });
      expect(page.isOn("White noise")).toBe(false);
      expect(page.isOn("Pink noise")).toBe(true);
    });

    it("moves the fine scale a step for each notch of a mouse wheel", async () => {
      const { page } = setUp();
      await page.toggle("White noise");
      const before = Number(page.level("White noise").value);

      fireEvent.wheel(page.fine(), { deltaY: -100 });
      fireEvent.wheel(page.fine(), { deltaY: -100 });

      expect(Number(page.level("White noise").value)).toBeCloseTo(before + 0.2);
    });

    it("offers the sounds once the last one is gone, and has nothing in hand", async () => {
      const { page, user } = setUp();
      await page.toggle("Pink noise");
      await page.turnOff("Pink noise");
      await page.open("Sounds");
      await page.close();

      expect(screen.queryByRole("region", { name: "In hand" })).toBeNull();
      await user.click(screen.getByRole("slider", { name: "Master volume" }));
      expect(page.shown()).toEqual(["Master volume", "50.0%"]);
      expect(await screen.findByText("No sounds are on.")).toBeInTheDocument();
      await page.click("Pick some");
      expect(screen.getByRole("dialog", { name: "Sounds" })).toBeInTheDocument();
    });
  });

  describe("what is in hand", () => {
    const stored = {
      masterVolume: 0.7,
      sounds: {
        "brown-noise": { enabled: true, volume: 0.46, balance: -0.2 },
        tone: { enabled: true, volume: 0.042, frequency: 6000 },
      },
    };
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(TEST_WIDTH_PX);
    });
    const strip = (slider) => slider.parentElement;

    it("never changes just by being taken", async () => {
      const { user, page } = setUp(stored);
      const before = saved();
      expect(page.shown()).toEqual(["Brown noise", "46.0%"]);

      await user.click(page.level("Pure tone"));
      expect(page.shown()).toEqual(["Pure tone", "4.2%"]);
      await user.click(screen.getByRole("slider", { name: "Pure tone pitch" }));
      expect(page.shown()).toEqual(["Pure tone pitch", "6000 Hz"]);
      const detail = await page.more("Pure tone");
      await user.click(detail.getByRole("slider", { name: "Pure tone balance" }));
      expect(page.shown()).toEqual(["Pure tone balance", "Center"]);
      await page.close();
      expect(page.shown()).toEqual(["Pure tone", "4.2%"]); // what was in hand before
      await user.click(screen.getByRole("slider", { name: "Master volume" }));
      expect(page.shown()).toEqual(["Master volume", "70.0%"]);
      await user.click(page.fine());

      expect(saved()).toEqual(before);
      expect(page.inHand().queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
    });

    it("is set by a drag on the bar and on the fine scale", () => {
      const { page } = setUp(stored);
      drag(strip(page.level("Pure tone")), 40); // 4 px per cent
      expect(page.shown()).toEqual(["Pure tone", "14.2%"]);
      drag(strip(page.fine()), 40); // 80 px per cent
      expect(page.shown()).toEqual(["Pure tone", "14.7%"]);
      expect(saved().sounds.tone.volume).toBeCloseTo(0.147, 6);
      expect(saved().sounds["brown-noise"].volume).toBe(0.46);
    });

    it("sets the pitch of the tone in its own row", () => {
      const { page } = setUp(stored);
      drag(strip(screen.getByRole("slider", { name: "Pure tone pitch" })), -100);
      // A quarter of the seven octaves of the range.
      expect(page.shown()).toEqual(["Pure tone pitch", "1784 Hz"]);
      expect(saved().sounds.tone.volume).toBe(0.042);
    });

    it("puts the value back when a drag on a bar was a scroll after all", () => {
      const { page } = setUp(stored);
      const bar = strip(page.level("Pure tone"));
      const at = (clientX, clientY) => ({ clientX, clientY, pointerId: 1, isPrimary: true });
      fireEvent.pointerDown(bar, { ...at(200, 10), button: 0 });
      fireEvent.pointerMove(bar, at(214, 12));
      fireEvent.pointerMove(bar, at(224, 14));
      expect(page.level("Pure tone")).toHaveAttribute("aria-valuetext", "6.7%");
      fireEvent.pointerMove(bar, at(226, 70));

      expect(page.level("Pure tone")).toHaveAttribute("aria-valuetext", "4.2%");
      expect(page.inHand().queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
    });

    it("goes back and forward one drag at a time, for each value on its own", async () => {
      const { user, page } = setUp(stored);
      drag(strip(page.level("Brown noise")), 40);
      drag(strip(page.level("Brown noise")), 40);
      drag(strip(page.level("Pure tone")), 80);
      await user.click(page.level("Brown noise"));
      expect(page.shown()).toEqual(["Brown noise", "66.0%"]);

      await page.click("Undo to 56.0%");
      await page.click("Undo to 46.0%");
      expect(page.shown()).toEqual(["Brown noise", "46.0%"]);
      expect(page.inHand().queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
      await page.click("Redo to 56.0%");
      expect(saved().sounds["brown-noise"].volume).toBeCloseTo(0.56, 6);
      expect(page.level("Pure tone")).toHaveAttribute("aria-valuetext", "24.2%");
    });

    it("moves by small steps with the arrow keys, which one Undo takes back", async () => {
      const { user, page } = setUp(stored);
      act(() => page.fine().focus());
      await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
      expect(page.shown()).toEqual(["Brown noise", "46.3%"]);
      await page.click("Undo to 46.0%");
      expect(page.shown()).toEqual(["Brown noise", "46.0%"]);
    });

    it("falls back to a sound that is on when a loaded mix lacks the one in hand", async () => {
      const mix = { sounds: { "white-noise": { enabled: true, volume: 0.3 } } };
      localStorage.setItem(MIXES_STORAGE_KEY, JSON.stringify([{ name: "Other", mix }]));
      const { user, page } = setUp(stored);
      drag(strip(page.level("Pure tone")), 80);
      await user.click(
        (await page.open("Saved mixes")).getByRole("button", { name: "Load Other" }),
      );
      await page.close();

      expect(page.shown()).toEqual(["White noise", "30.0%"]);
      expect(page.level("Pure tone")).toBeNull();

      // Back in the old mix, the steps of before the load are gone.
      await page.click("Undo");
      await user.click(page.level("Pure tone"));
      expect(page.shown()).toEqual(["Pure tone", "24.2%"]);
      expect(page.inHand().queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
    });

    it("stops at the volume limit on the bar and on the fine scale", async () => {
      localStorage.setItem("ringrelief:volume-cap:v1", "0.4");
      const { user, page } = setUp({ ...stored, masterVolume: 0.3 });
      const master = screen.getByRole("slider", { name: "Master volume" });
      await user.click(master);
      expect(page.fine()).toHaveAttribute("max", "40");

      drag(strip(master), 20); // the bar goes on past the limit: 4 px per cent
      expect(page.shown()).toEqual(["Master volume", "35.0%"]);
      drag(strip(master), 180);
      expect(page.shown()).toEqual(["Master volume", "40.0%"]);
      drag(strip(page.fine()), 180);
      expect(page.shown()).toEqual(["Master volume", "40.0%"]);
      expect(saved().masterVolume).toBe(0.4);
    });
  });

  it("opens one sheet at a time, and leads back to where it was opened", async () => {
    const { page } = setUp();
    for (const title of ["Sleep timer", "Gentle drift", "Saved mixes", "Sounds", "Themes"]) {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await page.open(title);
      expect(screen.getByRole("dialog")).toHaveAccessibleName(title);
      await page.close();
      expect(page.keyOf(title)).toHaveFocus();
    }
  });

  it("closes a sheet with its own key, and changes from one to another with the next", async () => {
    const { user, page } = setUp();
    await user.click(page.keyOf("Sleep timer"));
    expect(page.keyOf("Sleep timer")).toHaveAttribute("aria-expanded", "true");
    await user.click(page.keyOf("Gentle drift"));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Gentle drift");
    await user.click(page.keyOf("Gentle drift"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leads the keyboard from a bar to its fine scale and back", async () => {
    const { user, page } = setUp();
    await page.toggle("Pink noise", "White noise");
    act(() => page.level("Pink noise").focus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(page.fine()).toHaveFocus());
    expect(page.fine()).toHaveAccessibleName("Pink noise level, fine");
    await user.keyboard("{Escape}");
    expect(page.level("Pink noise")).toHaveFocus();
    // The arrow keys take a bar as well as set it.
    act(() => page.level("White noise").focus());
    await user.keyboard("{ArrowRight}");
    expect(page.shown()).toEqual(["White noise", "51.0%"]);
  });

  it("keeps the master volume and Play in use while a sheet is open", async () => {
    const { page } = setUp();
    await page.toggle("Pink noise");
    await page.open("Sounds");
    change(screen.getByRole("slider", { name: "Master volume" }), 40);
    expect(saved().masterVolume).toBe(0.4);
    await page.click("Play");
    expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Sounds" })).toBeInTheDocument();
  });

  it("fine-tunes and types the tone frequency", async () => {
    const { user, page } = setUp();
    await page.toggle("Pure tone");
    const tone = await page.more("Pure tone");
    // Re-queried each time: the field remounts (via its key) when the frequency changes.
    const frequencyField = () => tone.getByRole("spinbutton", { name: "Frequency in hertz" });

    await user.click(tone.getByRole("button", { name: "Raise pitch by 10 cents" }));
    expect(page.fine()).toHaveAccessibleName("Pure tone pitch, fine");
    expect(page.fine()).toHaveAttribute("aria-valuetext", "1006 Hz");

    await user.clear(frequencyField());
    await user.type(frequencyField(), "6000{Enter}");
    expect(page.fine()).toHaveAttribute("aria-valuetext", "6000 Hz");
  });

  it("clamps a typed frequency to the allowed range", async () => {
    const { user, page } = setUp();
    await page.toggle("Pure tone");
    const tone = await page.more("Pure tone");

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
      const timer = await mixerPage(user).open("Sleep timer"); // stays open
      await user.click(timer.getByRole("button", { name: "Stop after 15 minutes" }));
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

  it("stops a drag when another mix takes the sound away, and leaves the new one alone", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(TEST_WIDTH_PX);
    const handlers = {};
    vi.stubGlobal("navigator", {
      mediaSession: { setActionHandler: (action, handler) => (handlers[action] = handler) },
    });
    const mix = { sounds: { "white-noise": { enabled: true, volume: 0.3 } } };
    localStorage.setItem(MIXES_STORAGE_KEY, JSON.stringify([{ name: "Other", mix }]));
    const { page } = setUp({ sounds: { "pink-noise": { enabled: true, volume: 0.4 } } });

    drag(page.level("Pink noise").parentElement, 80, () => act(() => handlers.nexttrack()));

    expect(page.shown()).toEqual(["White noise", "30.0%"]);
    expect(document.querySelector(".mixer")).not.toHaveAttribute("data-dragging");
  });

  it("applies volume changes to the playing engine", async () => {
    const { page } = setUp();
    await page.toggle("Brown noise");
    await page.click("Play");
    // generator → filter stage → tone shelves → channel gain
    const [context] = contexts;
    const highShelf = context.filters.find((node) => node.type === "highshelf");
    const driftGain = context.gains.find((gain) => highShelf.isConnectedTo(gain));
    const channelGain = context.gains.find((gain) => driftGain.isConnectedTo(gain));

    change(page.level("Brown noise"), 100);

    expect(page.level("Brown noise")).toHaveAttribute("aria-valuetext", "100.0%");
    expect(channelGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, expect.any(Number));
  });

  it("tunes a noise sound with a band-pass or notch filter", async () => {
    const { user, page } = setUp();
    await page.toggle("White noise");
    await page.click("Play");
    const noise = await page.more("White noise");
    const [context] = contexts;
    const [filter] = context.filters;

    expect(noise.getByRole("radio", { name: "Off" })).toBeChecked();
    const frequency = () => noise.queryByRole("slider", { name: "White noise filter" });
    expect(frequency()).not.toBeInTheDocument();

    await user.click(noise.getByRole("radio", { name: "Notch" }));

    expect(noise.getByRole("group", { name: "Filter" })).toHaveAccessibleDescription(
      "Removes the sound around the filter frequency.",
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

    await user.click(frequency());
    expect(page.fine()).toHaveAccessibleName("White noise filter, fine");
    await user.click(noise.getByRole("radio", { name: "Off" }));
    expect(page.shown()).toEqual(["White noise", "50.0%"]); // no frequency left to hold
  });

  it("sets and re-centers balance for a sound and the master", async () => {
    const { user, page } = setUp();
    await page.toggle("Pink noise");
    const pink = await page.more("Pink noise");
    await user.click(pink.getByRole("slider", { name: "Pink noise balance" }));
    expect(page.fine()).toHaveAccessibleName("Pink noise balance, fine");
    expect(page.fine()).toHaveAttribute("aria-valuetext", "Center");
    expect(page.inHand().queryByRole("button", { name: "Center" })).not.toBeInTheDocument();

    change(page.fine(), -30);
    expect(page.fine()).toHaveAttribute("aria-valuetext", "30% left");

    await page.click("Center");
    expect(page.fine()).toHaveAttribute("aria-valuetext", "Center");
    await page.click("Undo to 30% left");
    expect(page.fine()).toHaveAttribute("aria-valuetext", "30% left");

    const master = await page.more("Master volume");
    await user.click(master.getByRole("slider", { name: "Master balance" }));
    expect(page.fine()).toHaveAccessibleName("Master balance, fine");
    change(page.fine(), 45);
    expect(page.fine()).toHaveAttribute("aria-valuetext", "45% right");
    expect(saved().masterBalance).toBe(0.45);
    expect(saved().sounds["pink-noise"].balance).toBe(-0.3);
  });

  it("restores saved settings, paused", () => {
    const { page } = setUp({
      masterVolume: 0.25,
      sounds: { "pink-noise": { enabled: true, volume: 0.4 } },
    });

    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Master volume" })).toHaveAttribute(
      "aria-valuetext",
      "25.0%",
    );
    expect(page.level("Pink noise")).toHaveAttribute("aria-valuetext", "40.0%");
  });

  describe("maximum volume", () => {
    const masterSlider = () => screen.getByRole("slider", { name: "Master volume" });
    /** Takes the master volume in hand and opens its panel. */
    const openLimit = ({ page }) => page.more("Master volume");

    it("is off by default; once set, the master slider can't go above it", async () => {
      const { user, page } = setUp();
      expect(masterSlider()).toHaveAttribute("max", "100");
      change(masterSlider(), 40);
      const limit = await openLimit({ user, page });
      expect(limit.getByText("Off")).toBeInTheDocument();

      await user.click(limit.getByRole("button", { name: "Set 40% as maximum volume" }));

      expect(limit.getByText("40%")).toBeInTheDocument();
      expect(masterSlider()).toHaveAttribute("max", "40");
      change(masterSlider(), 90);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "40.0%");
      change(masterSlider(), 30);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "30.0%");

      await user.click(limit.getByRole("button", { name: "Remove maximum" }));
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "30.0%");
      change(masterSlider(), 90);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "90.0%");
    });

    it("is remembered on the device but never saved with the mix", async () => {
      const { user, page } = setUp();
      const limit = await openLimit({ user, page });
      await user.click(limit.getByRole("button", { name: "Set 50% as maximum volume" }));
      expect(localStorage.getItem("ringrelief:volume-cap:v1")).toBe("0.5");
      change(masterSlider(), 40);
      expect(Object.keys(saved()).sort()).toEqual([
        "drift",
        "driftShape",
        "masterBalance",
        "masterVolume",
        "sounds",
      ]);

      cleanup();
      expect((await openLimit(setUp())).getByText("50%")).toBeInTheDocument();
    });

    it("says so when the maximum can't be saved", async () => {
      const { user, page } = setUp();
      const limit = await openLimit({ user, page });
      const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("full");
      });
      await user.click(limit.getByRole("button", { name: /as maximum volume/ }));
      setItem.mockRestore();
      expect(screen.getByRole("alert")).toHaveTextContent("Not saved");
    });

    it("holds playback to the maximum, and removing it doesn't make it louder", async () => {
      localStorage.setItem("ringrelief:volume-cap:v1", "0.2");
      const { user, page } = setUp({ masterVolume: 1 });
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "20.0%");
      await page.click("Play");
      await screen.findByRole("button", { name: "Pause" });
      const master = contexts[0].gains[0].gain;
      expect(master.value).toBeCloseTo(0.2 ** 3);

      const limit = await openLimit({ user, page });
      await user.click(limit.getByRole("button", { name: "Remove maximum" }));

      expect(master.value).toBeCloseTo(0.2 ** 3);
      expect(masterSlider()).toHaveAttribute("aria-valuetext", "20.0%");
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
    const { page } = setUp();
    await page.toggle(RAIN);
    await page.click("Play");
    await screen.findByRole("alert");

    await page.click("Dismiss");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // The button is gone; focus must stay near, or a keyboard starts over at the top.
    expect(document.body).not.toHaveFocus();

    await page.click("Pause");
    await page.click("Play");
    await page.toggle(RAIN);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await page.toggle(RAIN);
    await screen.findByRole("alert");
    fetch.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await page.click("Try again");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await waitFor(() => expect(contexts[0].bufferSources).toHaveLength(1));
  });

  it("forgets a failed recording that was turned off, once it loads", async () => {
    const fetch = vi.fn(async () => Promise.reject(new Error("no connection")));
    vi.stubGlobal("fetch", fetch);
    const { page } = setUp();
    await page.toggle(RAIN);
    await page.click("Play");
    await screen.findByRole("alert");

    await page.toggle(RAIN);
    fetch.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await page.toggle(RAIN);

    await waitFor(() => expect(contexts[0].bufferSources).toHaveLength(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("tries a recording that failed to load again once back online", async () => {
    const fetch = vi.fn(async () => Promise.reject(new Error("no connection")));
    vi.stubGlobal("fetch", fetch);
    const { page } = setUp();
    await page.toggle(RAIN);
    await page.click("Play");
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
    const { page } = setUp({ sounds: { tone: { enabled: true, volume: 0.5 } } });
    expect(page.level("Pure tone")).toHaveAttribute("aria-valuetext", "50.0%");

    await page.click("Play");
    await screen.findByRole("button", { name: "Pause" });

    // oscillator → drift → channel gain, with no level change of its own on the way
    const [oscillator] = contexts[0].oscillators;
    const [drift] = oscillator.connections;
    const [channelGain] = drift.connections;
    expect(drift.gain.value).toBe(1);
    expect(channelGain.gain.value).toBeCloseTo(0.125);
  });

  it("shows an error thrown while the engine is being updated", async () => {
    const { page } = setUp();
    await page.click("Play");
    contexts[0].createOscillator = () => {
      throw new Error("no more nodes");
    };

    await page.toggle("Pure tone");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Audio playback failed: no more nodes",
    );
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("shifts a recording's pitch and tilts its tone", async () => {
    const { user, page } = setUp();
    await page.toggle(RAIN);
    const rain = await page.more(RAIN);
    const bar = (name) => rain.getByRole("slider", { name: `${RAIN} ${name}` });

    await user.click(bar("pitch shift"));
    expect(page.fine()).toHaveAccessibleName(`${RAIN} pitch shift, fine`);
    act(() => page.fine().focus());
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(page.fine()).toHaveAttribute("aria-valuetext", "+2 semitones");
    expect(bar("pitch shift")).toHaveAttribute("aria-valuetext", "+2 semitones");

    await user.click(bar("tone"));
    change(page.fine(), -40);
    expect(page.fine()).toHaveAttribute("aria-valuetext", "40% darker");
    expect(saved().sounds["rain-spring-city"]).toMatchObject({ shift: 2, tone: -0.4 });

    await user.click(rain.getByRole("button", { name: "Reset shape" }));
    expect(page.fine()).toHaveAttribute("aria-valuetext", "Neutral");
    expect(bar("pitch shift")).toHaveAttribute("aria-valuetext", "Original");
    expect(saved().sounds["rain-spring-city"]).toMatchObject({ shift: 0, tone: 0 });

    // Each of the two can be taken back on its own.
    await page.click("Undo to 40% darker");
    await user.click(bar("pitch shift"));
    await page.click("Undo to +2 semitones");
    expect(saved().sounds["rain-spring-city"]).toMatchObject({ shift: 2, tone: -0.4 });
  });

  it("offers tone but not pitch shift on generated noise", async () => {
    const { page } = setUp();
    await page.toggle("Pink noise");
    const pink = await page.more("Pink noise");

    expect(pink.getByRole("slider", { name: "Pink noise tone" })).toBeInTheDocument();
    expect(pink.queryByRole("slider", { name: /pitch shift$/ })).not.toBeInTheDocument();
  });

  it("finds the pitch of a ringing by higher / lower answers", async () => {
    const { user, page } = setUp();
    await page.toggle("Pure tone");
    const tone = await page.more("Pure tone");

    await user.click(tone.getByRole("button", { name: "Start" }));
    expect(page.fine()).toHaveAttribute("aria-valuetext", "1414 Hz");

    await user.click(tone.getByRole("button", { name: "Ringing is higher" }));
    expect(page.fine()).toHaveAttribute("aria-valuetext", "4757 Hz");
    await user.click(tone.getByRole("button", { name: "Sounds the same" }));

    expect(tone.getByText(/Closest match/)).toHaveTextContent("4757 Hz");
    await user.click(tone.getByRole("button", { name: "Octave lower" }));
    expect(page.fine()).toHaveAttribute("aria-valuetext", "2379 Hz");
  });

  it("goes back to the tone before a wrong answer", async () => {
    const { user, page } = setUp();
    await page.toggle("Pure tone");
    const tone = await page.more("Pure tone");
    await user.click(tone.getByRole("button", { name: "Start" }));
    expect(tone.queryByRole("button", { name: "Previous step" })).not.toBeInTheDocument();

    await user.click(tone.getByRole("button", { name: "Ringing is higher" }));
    await user.click(tone.getByRole("button", { name: "Ringing is lower" }));
    await user.click(tone.getByRole("button", { name: "Previous step" }));
    expect(page.fine()).toHaveAttribute("aria-valuetext", "4757 Hz");
    await user.click(tone.getByRole("button", { name: "Previous step" }));
    expect(page.fine()).toHaveAttribute("aria-valuetext", "1414 Hz");
    expect(tone.getByText(/^Step 1 of/)).toBeInTheDocument();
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

    expect(mixerPage(user).isOn("Brown noise")).toBe(true);
    expect(screen.queryByRole("region", { name: "Shared mix" })).not.toBeInTheDocument();
  });

  it("copies a link to the current mix", async () => {
    const { page } = setUp();
    await page.toggle("Pink noise");

    await page.open("Saved mixes");
    await page.click("Copy link to current mix");

    const copied = await navigator.clipboard.readText();
    expect(copied).toMatch(/#mix=/);
    expect(screen.getByText(/Link copied/)).toBeInTheDocument();
  });

  describe("Claude's corner", () => {
    it("notches the other sounds at the tone's pitch", async () => {
      const { user, page } = setUp();
      await page.toggle("Pure tone");
      const tone = await page.more("Pure tone");
      expect(tone.queryByRole("button", { name: /Notch other sounds/ })).not.toBeInTheDocument();
      await page.toggle("Pink noise");
      await page.more("Pure tone");

      // It replaces their filters, so it can be taken back.
      await page.click("Notch other sounds at 1000 Hz");
      expect(saved().sounds["pink-noise"].filter).toBe("notch");
      await page.click("Undo");
      expect(saved().sounds["pink-noise"].filter).toBe("none");
      await page.click("Notch other sounds at 1000 Hz");

      const pink = await page.more("Pink noise");
      expect(pink.getByRole("radio", { name: "Notch" })).toBeChecked();
      await user.click(pink.getByRole("slider", { name: "Pink noise filter" }));
      expect(page.fine()).toHaveAccessibleName("Pink noise filter, fine");
      expect(page.fine()).toHaveAttribute("aria-valuetext", "1000 Hz");
    });

    it("saves, loads, and deletes mixes", async () => {
      const { page } = setUp();
      await page.toggle("Pink noise");
      await page.saveMix("Bedtime");
      await page.turnOff("Pink noise");
      await page.open("Saved mixes");
      expect(page.isOn("Pink noise")).toBe(false);
      await page.click("Load Bedtime");
      expect(page.isOn("Pink noise")).toBe(true);
      expect(page.keyOf("Saved mixes")).toHaveAccessibleName("Mixes, Bedtime is loaded");

      await page.click("Delete Bedtime");
      expect(screen.queryByRole("button", { name: "Load Bedtime" })).not.toBeInTheDocument();
    });

    it("starts with pink noise when no sound is on, and leaves a mix alone", async () => {
      const { page } = setUp();
      await page.click("Play");
      expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();
      expect(screen.getAllByRole("slider", { name: / level$/ })).toHaveLength(1);
      const level = screen.getByRole("slider", { name: "Pink noise level" });
      expect(level).toHaveValue("80");

      fireEvent.change(level, { target: { value: "30" } });
      await page.click("Pause");
      await page.click("Play");
      expect(screen.getAllByRole("slider", { name: / level$/ })).toHaveLength(1);
      expect(screen.getByRole("slider", { name: "Pink noise level" })).toHaveValue("30");
    });

    it("toggles playback with the space bar, but not while a control has focus", async () => {
      const user = userEvent.setup();
      render(<Mixer />);

      await user.keyboard(" ");
      expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();

      act(() => screen.getByRole("button", { name: "Add" }).focus());
      await user.keyboard(" ");
      expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();

      // A slider has no use for it.
      act(() => screen.getByRole("slider", { name: "Master volume" }).focus());
      await user.keyboard(" ");
      expect(await screen.findByRole("button", { name: "Play" })).toBeInTheDocument();
    });

    it("saves gentle drift with the mix", async () => {
      const { page } = setUp();
      const drift = await page.open("Gentle drift");
      fireEvent.click(drift.getByRole("switch", { name: "Gentle drift" }));
      expect(saved().drift).toBe(true);
      expect(page.keyOf("Gentle drift")).toHaveTextContent("Drift on");
    });

    it("shapes the drift, which turns it on, and goes back to the original", async () => {
      const { user, page } = setUp();
      const drift = await page.open("Gentle drift");
      const parts = ["How far", "How often", "Side to side"];
      const take = async (name) => {
        await user.click(drift.getByRole("slider", { name }));
        return page.fine();
      };
      const values = async () => {
        const texts = [];
        for (const name of parts) texts.push((await take(name)).getAttribute("aria-valuetext"));
        return texts;
      };
      const original = ["−4 to +1 dB", "Every 8 s", "Off"];
      expect(await values()).toEqual(original);

      change(await take("How far"), 150);
      expect(saved().drift).toBe(true);
      change(await take("How often"), 20);
      change(await take("Side to side"), 30);
      const changed = ["−6 to +1 dB", "Every 20 s", "Up to 30%"];
      expect(await values()).toEqual(changed);

      await user.click(drift.getByRole("button", { name: "Back to the original drift" }));
      expect(await values()).toEqual(original);
      await user.click(page.inHand().getByRole("button", { name: "Undo to Up to 30%" }));
      expect(await values()).toEqual([...original.slice(0, 2), changed[2]]);
    });

    it("can keep a sound steady while the others drift", async () => {
      const { user, page } = setUp();
      await page.toggle("Pink noise");
      const name = "Keep steady while the others drift";
      const before = await page.more("Pink noise");
      expect(before.queryByRole("switch", { name })).not.toBeInTheDocument();

      const drift = await page.open("Gentle drift");
      await user.click(drift.getByRole("switch", { name: "Gentle drift" }));
      await page.close();
      await user.click((await page.more("Pink noise")).getByRole("switch", { name }));

      expect(saved().sounds["pink-noise"].steady).toBe(true);
      expect(saved().sounds["white-noise"].steady).toBe(false);
    });

    it("holds the sleep timer over a pause and a reload, and goes on with Play", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const { unmount } = render(<Mixer />);
        const page = mixerPage(user);
        await page.open("Sleep timer");
        await page.click("Stop after 15 minutes");
        expect(screen.getByText(/^Waits for Play, with 15:00 left/)).toBeInTheDocument();
        act(() => vi.advanceTimersByTime(20 * 60_000)); // doesn't count before Play
        await user.click(screen.getByRole("button", { name: "Play" }));
        expect(await screen.findByRole("timer")).toHaveTextContent(/^Stops in 1[45]:/);

        act(() => vi.advanceTimersByTime(5 * 60_000));
        await user.click(screen.getByRole("button", { name: "Pause" }));
        act(() => vi.advanceTimersByTime(30 * 60_000));
        expect(page.keyOf("Sleep timer")).toHaveTextContent("10m");

        unmount();
        render(<Mixer />);
        expect(page.keyOf("Sleep timer")).toHaveTextContent("10m");
        await user.click(screen.getByRole("button", { name: "Play" }));
        expect(await screen.findByText(/^Stops at/, { selector: "header p" })).toBeInTheDocument();
        act(() => vi.advanceTimersByTime(10 * 60_000));
        expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
        expect(page.keyOf("Sleep timer")).toHaveTextContent("Timer");
      } finally {
        vi.useRealTimers();
      }
    });

    it("fades out and pauses when the sleep timer ends", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        render(<Mixer />);
        await user.click(screen.getByRole("button", { name: "Play" }));
        const page = mixerPage(user);
        await page.open("Sleep timer");
        await page.click("Stop after 15 minutes");
        expect(page.keyOf("Sleep timer")).toHaveTextContent("15m");
        expect(screen.getByText(/^Stops at/, { selector: "header p" })).toBeInTheDocument();
        expect(screen.getByRole("timer")).toHaveTextContent("Stops in 15:00");
        const fadeGain = contexts[0].gains[1].gain;
        // Scheduled at once on the audio clock, to start 14 minutes from now.
        expect(fadeGain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(840, 0), 12);

        act(() => vi.advanceTimersByTime(14 * 60_000));

        act(() => vi.advanceTimersByTime(60_000));
        expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
        expect(screen.queryByRole("timer")).not.toBeInTheDocument();
        expect(page.keyOf("Sleep timer")).toHaveTextContent("Timer");
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
