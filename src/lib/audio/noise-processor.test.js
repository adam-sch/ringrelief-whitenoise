import { beforeAll, describe, expect, it, vi } from "vitest";
import { NOISE_COLORS, NOISE_PROCESSOR_NAME } from "./constants";

/**
 * Runs the real worklet file (public/worklets/noise-processor.js) against stand-ins
 * for the AudioWorkletGlobalScope globals.
 */

const BLOCK_SIZE = 128;
const BLOCKS = 400; // ~1 s at 48 kHz: enough for stable statistics

let registeredName;
let NoiseProcessor;

beforeAll(async () => {
  class AudioWorkletProcessor {
    port = { onmessage: null };
  }
  vi.stubGlobal("AudioWorkletProcessor", AudioWorkletProcessor);
  vi.stubGlobal("registerProcessor", (name, processorClass) => {
    registeredName = name;
    NoiseProcessor = processorClass;
  });

  await import("../../../public/worklets/noise-processor.js");
  vi.unstubAllGlobals();
});

/** Runs the processor for `blocks` render quanta and returns each channel's samples. */
function render(processor, { blocks = BLOCKS, channels = 2 } = {}) {
  const result = Array.from({ length: channels }, () => new Float32Array(blocks * BLOCK_SIZE));
  for (let block = 0; block < blocks; block++) {
    const output = Array.from({ length: channels }, () => new Float32Array(BLOCK_SIZE));
    processor.process([], [output]);
    output.forEach((samples, channel) => result[channel].set(samples, block * BLOCK_SIZE));
  }
  return result;
}

function rmsDb(samples) {
  const meanSquare = samples.reduce((sum, x) => sum + x * x, 0) / samples.length;
  return 10 * Math.log10(meanSquare);
}

/** Correlation between neighbouring samples: ~0 for white noise, near 1 for brown. */
function lagOneAutocorrelation(samples) {
  const mean = samples.reduce((sum, x) => sum + x, 0) / samples.length;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < samples.length; i++) {
    const deviation = samples[i] - mean;
    denominator += deviation * deviation;
    if (i > 0) {
      numerator += deviation * (samples[i - 1] - mean);
    }
  }
  return numerator / denominator;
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

const create = (color) => new NoiseProcessor({ processorOptions: { color } });

describe("noise processor", () => {
  it("registers under the name the engine uses", () => {
    expect(registeredName).toBe(NOISE_PROCESSOR_NAME);
  });

  it.each(NOISE_COLORS)("%s noise stays within [-1, 1] and is not silent", (color) => {
    const [samples] = render(create(color));

    expect(Math.max(...samples)).toBeLessThanOrEqual(1);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(-1);
    expect(rmsDb(samples)).toBeGreaterThan(-30);
  });

  it("outputs every color at roughly the same level", () => {
    const levels = NOISE_COLORS.map((color) => rmsDb(render(create(color))[0]));

    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(2);
  });

  it("gets progressively darker from white to pink to brown", () => {
    const [white, pink, brown] = NOISE_COLORS.map((color) =>
      lagOneAutocorrelation(render(create(color))[0]),
    );

    expect(Math.abs(white)).toBeLessThan(0.05);
    expect(pink).toBeGreaterThan(0.3);
    expect(brown).toBeGreaterThan(0.95);
    expect(pink).toBeLessThan(brown);
  });

  it("generates uncorrelated left and right channels", () => {
    const [left, right] = render(create("white"));

    expect(Math.abs(correlation(left, right))).toBeLessThan(0.05);
  });

  it("stops processing after a stop message", () => {
    const processor = create("white");
    processor.port.onmessage({ data: { type: "stop" } });

    expect(processor.process([], [[new Float32Array(BLOCK_SIZE)]])).toBe(false);
  });

  it("rejects unknown colors", () => {
    expect(() => create("blue")).toThrow(/Unknown noise color/);
  });
});
