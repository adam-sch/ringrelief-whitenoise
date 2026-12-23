import { describe, expect, it } from "vitest";
import { smoothLoopSeam } from "./loop-seam";

const RATE = 8000;

/** @param {...((i: number) => number)} channels */
function createBuffer(...channels) {
  const data = channels.map((sample) => Float32Array.from({ length: RATE }, (_, i) => sample(i)));
  return {
    sampleRate: RATE,
    length: RATE,
    duration: 1,
    numberOfChannels: data.length,
    getChannelData: (channel) => data[channel],
  };
}

/** The largest step between neighbouring samples while playing across the join. */
function largestStep(buffer, end, channel = 0) {
  const samples = buffer.getChannelData(channel);
  const played = [...samples.slice(end - 400, end), ...samples.slice(0, 400)];
  return Math.max(...played.slice(1).map((value, i) => Math.abs(value - played[i])));
}

/** Repeatable noise, −0.5 to 0.5. @param {number} seed */
const noise = (seed) => (i) => {
  const x = Math.sin((i + 1) * 12.9898 + seed) * 43758.5453;
  return x - Math.floor(x) - 0.5;
};

describe("smoothLoopSeam", () => {
  it("ends the loop slightly early and carries on where it left off", () => {
    const buffer = createBuffer(noise(1), noise(2));
    const samples = [0, 1].map((channel) => buffer.getChannelData(channel).slice());

    const end = Math.round(smoothLoopSeam(buffer) * RATE);

    expect(end).toBeLessThanOrEqual(RATE - 0.02 * RATE);
    expect(end).toBeGreaterThanOrEqual(RATE - 0.05 * RATE);
    for (const channel of [0, 1]) {
      const smoothed = buffer.getChannelData(channel);
      expect(smoothed[0]).toBeCloseTo(samples[channel][end], 5);
      expect(smoothed.slice(160)).toEqual(samples[channel].slice(160)); // the rest is untouched
    }
  });

  it("removes the jump from a tone that doesn't fit the loop", () => {
    const tone = (i) => Math.sin((2 * Math.PI * 100.4 * i) / RATE + 1);
    const buffer = createBuffer(tone);
    const inside = Math.max(
      ...Array.from({ length: 400 }, (_, i) => Math.abs(tone(i + 1) - tone(i))),
    );
    expect(largestStep(buffer, RATE)).toBeGreaterThan(3 * inside);

    const end = Math.round(smoothLoopSeam(buffer) * RATE);

    expect(largestStep(buffer, end)).toBeLessThan(1.1 * inside);
    expect(Math.max(...buffer.getChannelData(0).slice(0, 160))).toBeGreaterThan(0.95); // no dip
    expect(Math.max(...buffer.getChannelData(0).slice(0, 160))).toBeLessThan(1.05); // no swell
  });

  it("works once per buffer, since a buffer is shared and replayed", () => {
    const buffer = createBuffer(noise(1));
    const first = smoothLoopSeam(buffer);
    const samples = buffer.getChannelData(0).slice();

    expect(smoothLoopSeam(buffer)).toBe(first);
    expect(buffer.getChannelData(0)).toEqual(samples);
  });

  it("leaves silence silent, and very short buffers alone", () => {
    const silence = createBuffer(() => 0);
    smoothLoopSeam(silence);
    expect(silence.getChannelData(0).every((value) => value === 0)).toBe(true);

    const short = { ...createBuffer(noise(1)), length: 100, duration: 100 / RATE };
    expect(smoothLoopSeam(short)).toBe(100 / RATE);
  });
});
