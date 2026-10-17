/**
 * AudioWorklet processor that generates white, pink, or brown noise.
 *
 * Served as a static file because worklet modules are loaded by URL and run in
 * their own global scope (AudioWorkletGlobalScope), so this file cannot import
 * from `src/`. See docs/decisions/0001-noise-worklet-in-public.md.
 *
 * Globals provided by that scope: AudioWorkletProcessor, registerProcessor.
 */

/**
 * Each factory returns a stateful function that yields the next sample.
 *
 * Output levels are matched to roughly the same RMS (≈ −14 dBFS) so that switching
 * between colours doesn't jump in loudness. Measured in Chromium at 48 kHz.
 */
const GENERATORS = {
  // Uniform white noise has an RMS of 1/√3 (≈ −4.8 dBFS); scale it down to match.
  white: () => () => (Math.random() * 2 - 1) * 0.35,

  // Paul Kellet's refined pink noise filter (−3 dB/octave), accurate to ±0.05 dB
  // above 9.2 Hz at 44.1 kHz. At 48 kHz the response shifts slightly, which is
  // inaudible for this purpose.
  pink: () => {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    return () => {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      return pink * 0.11;
    };
  },

  // Brown (red) noise (−6 dB/octave): leaky integration of white noise. The leak
  // keeps the random walk from drifting away from zero.
  brown: () => {
    let last = 0;
    return () => {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      return last * 3.5;
    };
  },
};

class NoiseProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    const createGenerator = GENERATORS[processorOptions?.color];
    if (!createGenerator) {
      throw new Error(`Unknown noise color "${processorOptions?.color}"`);
    }
    this.createGenerator = createGenerator;
    /** One generator per output channel, created lazily, so channels are uncorrelated. */
    this.generators = [];
    this.stopped = false;
    this.port.onmessage = ({ data }) => {
      if (data?.type === "stop") {
        this.stopped = true;
      }
    };
  }

  process(_inputs, outputs) {
    if (this.stopped) {
      return false;
    }
    const output = outputs[0];
    for (let channel = 0; channel < output.length; channel++) {
      this.generators[channel] ??= this.createGenerator();
      const next = this.generators[channel];
      const samples = output[channel];
      for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.min(Math.max(next(), -1), 1);
      }
    }
    return true;
  }
}

registerProcessor("noise-processor", NoiseProcessor);
