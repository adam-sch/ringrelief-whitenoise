// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { AMBIENT_PROCESSORS } from "./constants";

/**
 * Runs the real ambient worklet files (public/worklets/) against stand-ins for the
 * AudioWorkletGlobalScope globals, checking every preset in the sound catalog.
 */

const SAMPLE_RATE = 48_000;
const BLOCK_SIZE = 128;
const SECONDS = 6;

const registered = {};

beforeAll(async () => {
  vi.stubGlobal("sampleRate", SAMPLE_RATE);
  vi.stubGlobal(
    "AudioWorkletProcessor",
    class {
      port = { onmessage: null };
    },
  );
  vi.stubGlobal("registerProcessor", (name, processorClass) => {
    registered[name] = processorClass;
  });
  await import("../../../public/worklets/cricket-processor.js");
  await import("../../../public/worklets/rain-processor.js");
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const AMBIENT_SOUNDS = SOUNDS.filter((sound) => sound.kind === "ambient");

const create = (sound) =>
  new registered[AMBIENT_PROCESSORS[sound.generator]]({ processorOptions: sound.options });

/** Renders `seconds` of stereo output. */
function render(processor, seconds = SECONDS) {
  const length = Math.ceil((seconds * SAMPLE_RATE) / BLOCK_SIZE) * BLOCK_SIZE;
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (let offset = 0; offset < length; offset += BLOCK_SIZE) {
    processor.process(
      [],
      [[left.subarray(offset, offset + BLOCK_SIZE), right.subarray(offset, offset + BLOCK_SIZE)]],
    );
  }
  return { left, right };
}

/** Largest absolute sample. A loop, because spreading huge arrays overflows the stack. */
function peak(samples) {
  let max = 0;
  for (const sample of samples) max = Math.max(max, Math.abs(sample));
  return max;
}

const rmsDb = (samples) =>
  10 * Math.log10(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);

/** Power at one frequency (Goertzel algorithm), relative units. */
function powerAt(samples, frequency) {
  const coefficient = 2 * Math.cos((2 * Math.PI * frequency) / SAMPLE_RATE);
  let previous = 0;
  let beforePrevious = 0;
  for (const sample of samples) {
    const current = sample + coefficient * previous - beforePrevious;
    beforePrevious = previous;
    previous = current;
  }
  return previous ** 2 + beforePrevious ** 2 - coefficient * previous * beforePrevious;
}

function correlation(a, b) {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return ab / Math.sqrt(aa * bb);
}

describe("ambient processors", () => {
  it("register under the names the engine uses", () => {
    expect(Object.keys(registered).sort()).toEqual(Object.values(AMBIENT_PROCESSORS).sort());
  });

  describe.each(AMBIENT_SOUNDS.map((sound) => [sound.label, sound]))("%s", (_label, sound) => {
    // Rendered on first use: processors only exist once beforeAll has loaded them.
    let output;
    const rendered = () => (output ??= render(create(sound)));

    it("stays within [-1, 1]", () => {
      const { left, right } = rendered();
      expect(peak(left)).toBeLessThanOrEqual(1);
      expect(peak(right)).toBeLessThanOrEqual(1);
    });

    it("plays near the level of the noise colors (about −14 dBFS RMS)", () => {
      const { left, right } = rendered();
      const level = (rmsDb(left) + rmsDb(right)) / 2;
      // Sparse presets are peak-limited and sit lower; see the note in data/sounds.js.
      expect(level).toBeGreaterThan(-24);
      expect(level).toBeLessThan(-12);
    });
  });

  it("puts cricket energy at the carrier frequency", () => {
    const sound = AMBIENT_SOUNDS.find((s) => s.id === "crickets-single-slow");
    const { left } = render(create(sound));
    const carrier = sound.options.carrier;

    expect(powerAt(left, carrier)).toBeGreaterThan(100 * powerAt(left, carrier / 2));
  });

  it("leaves a single cricket silent between chirps", () => {
    const sound = AMBIENT_SOUNDS.find((s) => s.id === "crickets-single-slow");
    const { left } = render(create(sound));
    const silent = left.filter((x) => x === 0).length / left.length;

    // 3 pulses of 20 ms per 600 ms chirp: sound ~10% of the time.
    expect(silent).toBeGreaterThan(0.8);
  });

  it("gives rain different left and right channels", () => {
    for (const sound of AMBIENT_SOUNDS.filter((s) => s.generator === "rain")) {
      const { left, right } = render(create(sound), 3);
      expect(Math.abs(correlation(left, right))).toBeLessThan(0.6);
    }
  });

  it("stops processing after a stop message", () => {
    for (const sound of AMBIENT_SOUNDS) {
      const processor = create(sound);
      processor.port.onmessage({ data: { type: "stop" } });
      const block = [new Float32Array(BLOCK_SIZE), new Float32Array(BLOCK_SIZE)];
      expect(processor.process([], [block])).toBe(false);
    }
  });

  it("falls back to defaults for missing options", () => {
    for (const name of Object.values(AMBIENT_PROCESSORS)) {
      const processor = new registered[name]({});
      const block = [new Float32Array(BLOCK_SIZE), new Float32Array(BLOCK_SIZE)];
      expect(processor.process([], [block])).toBe(true);
    }
  });
});
