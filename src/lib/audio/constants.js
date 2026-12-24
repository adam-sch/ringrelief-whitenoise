import { versionedUrl } from "@/data/file-versions";

/** Name the noise processor registers under. Must match `public/worklets/noise-processor.js`. */
export const NOISE_PROCESSOR_NAME = "noise-processor";

/** URL the noise worklet module is served from (a static file in `public/`). */
export const NOISE_WORKLET_URL = versionedUrl("/worklets/noise-processor.js");

export const NOISE_COLORS = Object.freeze(["white", "pink", "brown"]);

/** Filter widths, as the biquad's Q: a higher Q is a narrower band or notch. */
export const FILTER_WIDTHS = Object.freeze({ narrow: 4, medium: 1, wide: 0.35 });

/** `"none"` bypasses the filter; the others are `BiquadFilterNode` types. */
export const FILTER_TYPES = Object.freeze(["none", "bandpass", "notch"]);

/** Audible frequency range used to clamp pitch values, in Hz. */
export const MIN_FREQUENCY = 20;
export const MAX_FREQUENCY = 20_000;

/** Pivot of the tone (tilt) control: below it gets louder as above gets quieter, and vice versa. */
export const TILT_PIVOT_HZ = 1000;

/** Each shelf of the tone control moves by up to this much, in dB, so the full tilt is twice this. */
export const TILT_SHELF_DB = 8;

/** Time constant (seconds) of the short dip that hides a filter being switched. */
export const FILTER_SWITCH_TIME_CONSTANT = 0.03;

/** How long that dip takes to become inaudible: 8 time constants ≈ −70 dB. */
export const FILTER_SWITCH_MS = FILTER_SWITCH_TIME_CONSTANT * 8 * 1000;

/** How far a recording can be shifted, in semitones, each way: one octave. */
export const MAX_SHIFT_SEMITONES = 12;

/**
 * How many decoded recordings to keep after their sound is turned off, so that switching
 * back and forth is instant. Each takes about 23 MB of memory per minute of audio.
 */
export const IDLE_BUFFERS_KEPT = 2;

/** Time constant (seconds) for pitch shifts: slow enough to glide rather than jump. */
export const SHIFT_TIME_CONSTANT = 0.15;

/**
 * Gentle drift as it was first made, and still the default: a new level for each sound
 * every 8 s. The glide's time constant is half of that.
 */
export const DRIFT_SHAPE = Object.freeze({ depth: 1, seconds: 8, sides: 0 });

/** What each part of the drift can be set to. */
export const DRIFT_LIMITS = Object.freeze({
  depth: Object.freeze({ min: 0.25, max: 2.5 }),
  seconds: Object.freeze({ min: 4, max: 60 }),
  sides: Object.freeze({ min: 0, max: 1 }),
});

/** How far gentle drift moves a sound at depth 1, in dB relative to its set volume. */
export const DRIFT_RANGE_DB = Object.freeze({ min: -4, max: 1 });

/** Output limiter settings, as `DynamicsCompressorNode` parameters (dB and seconds). */
export const LIMITER = Object.freeze({
  threshold: -3,
  knee: 0,
  ratio: 20,
  attack: 0.003,
  release: 0.25,
});

/**
 * Make-up gain the browser adds to those settings, in dB. The Web Audio spec defines it
 * as 0.6 of the reduction a full-scale signal gets: here 3 dB over the threshold at 20:1,
 * so 0.6 × 2.85 dB = 1.71 dB.
 */
export const LIMITER_MAKE_UP_DB = 0.6 * 2.85;

/** Time constant (seconds) for parameter changes: fast, but long enough to avoid clicks. */
export const RAMP_TIME_CONSTANT = 0.02;

/** Time constant (seconds) for fading channels and the master output in or out. */
export const FADE_TIME_CONSTANT = 0.075;

/**
 * Time constant (seconds) for the master level coming up when it isn't following a finger
 * on the slider: playback starting at the restored volume, or a volume cap being lifted.
 */
export const MASTER_RISE_TIME_CONSTANT = 0.3;

/** How slowly a sound joins others that are playing: most of the way after about 1.5 s. */
export const SOUND_RISE_TIME_CONSTANT = 0.5;

/** How long a fade takes to become inaudible: 8 time constants ≈ −70 dB. */
export const FADE_DURATION_MS = FADE_TIME_CONSTANT * 8 * 1000;
