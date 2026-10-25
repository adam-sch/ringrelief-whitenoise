/** Name the noise processor registers under. Must match `public/worklets/noise-processor.js`. */
export const NOISE_PROCESSOR_NAME = "noise-processor";

/** URL the noise worklet module is served from (a static file in `public/`). */
export const NOISE_WORKLET_URL = "/worklets/noise-processor.js";

/**
 * Processor names for each ambient generator. Must match the `registerProcessor`
 * calls in `public/worklets/`.
 */
export const AMBIENT_PROCESSORS = Object.freeze({
  crickets: "cricket-processor",
  rain: "rain-processor",
});

/** Every worklet module the engine loads at startup. */
export const WORKLET_URLS = Object.freeze([
  NOISE_WORKLET_URL,
  "/worklets/cricket-processor.js",
  "/worklets/rain-processor.js",
]);

export const NOISE_COLORS = Object.freeze(["white", "pink", "brown"]);

/** `"none"` bypasses the filter; the others are `BiquadFilterNode` types. */
export const FILTER_TYPES = Object.freeze(["none", "bandpass", "notch"]);

/** Audible frequency range used to clamp pitch values, in Hz. */
export const MIN_FREQUENCY = 20;
export const MAX_FREQUENCY = 20_000;

/** Time constant (seconds) for parameter changes: fast, but long enough to avoid clicks. */
export const RAMP_TIME_CONSTANT = 0.02;

/** Time constant (seconds) for fading channels and the master output in or out. */
export const FADE_TIME_CONSTANT = 0.075;

/** How long a fade takes to become inaudible: 8 time constants ≈ −70 dB. */
export const FADE_DURATION_MS = FADE_TIME_CONSTANT * 8 * 1000;
