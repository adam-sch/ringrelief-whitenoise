/**
 * The sounds the mixer offers. Labels describe what is generated; every sound here
 * is synthesized in real time (no recordings).
 *
 * Ambient sounds are presets for a generator in `public/worklets/`: `options` is
 * passed to the processor as-is (see its DEFAULTS for every parameter).
 *
 * Each preset's `gain` was measured offline (60 s at 48 kHz) to match the noise colors
 * at ≈ −14 dBFS RMS, except where that would push peaks more than ~2 dB into the
 * processor's soft limiter. Sparse sounds (a single cricket, light rain) are therefore
 * limited by their peaks and sit a few dB lower. `ambient-sounds.test.js` checks the
 * resulting levels stay in range.
 *
 * @typedef {"noise" | "tone" | "crickets" | "rain"} SoundCategory
 * @typedef {{ id: string, label: string, category: SoundCategory, kind: "noise", color: import("@/lib/audio/sources/types").NoiseColor }} NoiseSound
 * @typedef {{ id: string, label: string, category: SoundCategory, kind: "tone" }} ToneSound
 * @typedef {{ id: string, label: string, category: SoundCategory, kind: "ambient", generator: import("@/lib/audio/sources/types").AmbientGenerator, options: object }} AmbientSound
 * @typedef {NoiseSound | ToneSound | AmbientSound} Sound
 */

/** Display order and headings for the categories. */
export const CATEGORIES = Object.freeze([
  { id: "noise", label: "Noise" },
  { id: "tone", label: "Tone" },
  { id: "crickets", label: "Crickets" },
  { id: "rain", label: "Rain" },
]);

/** @type {readonly Sound[]} */
export const SOUNDS = Object.freeze([
  { id: "white-noise", label: "White noise", category: "noise", kind: "noise", color: "white" },
  { id: "pink-noise", label: "Pink noise", category: "noise", kind: "noise", color: "pink" },
  { id: "brown-noise", label: "Brown noise", category: "noise", kind: "noise", color: "brown" },

  { id: "tone", label: "Pure tone", category: "tone", kind: "tone" },

  {
    id: "crickets-single-slow",
    label: "Crickets: single, slow chirp",
    category: "crickets",
    kind: "ambient",
    generator: "crickets",
    options: {
      voices: 1,
      carrier: 4600,
      pulsesPerChirp: 3,
      pulseDuration: 0.02,
      pulsePeriod: 0.042,
      chirpPeriod: 0.6,
      jitter: 0.04,
      gain: 1.83,
    },
  },
  {
    id: "crickets-trio-fast",
    label: "Crickets: trio, fast chirp",
    category: "crickets",
    kind: "ambient",
    generator: "crickets",
    options: {
      voices: 3,
      carrier: 4900,
      carrierSpread: 180,
      pulsesPerChirp: 4,
      pulseDuration: 0.014,
      pulsePeriod: 0.03,
      chirpPeriod: 0.32,
      jitter: 0.06,
      restChance: 0.02,
      distance: [0.6, 1],
      gain: 0.98,
    },
  },
  {
    id: "crickets-trill",
    label: "Crickets: trill",
    category: "crickets",
    kind: "ambient",
    generator: "crickets",
    options: {
      voices: 2,
      carrier: 2900,
      carrierSpread: 60,
      pulsesPerChirp: 70,
      pulseDuration: 0.011,
      pulsePeriod: 0.02,
      chirpPeriod: 1.9,
      jitter: 0.15,
      distance: [0.7, 1],
      stereoWidth: 0.6,
      glide: 0,
      attack: 0.4,
      gain: 1.01,
    },
  },
  {
    id: "crickets-chorus",
    label: "Crickets: chorus",
    category: "crickets",
    kind: "ambient",
    generator: "crickets",
    options: {
      voices: 10,
      carrier: 4700,
      carrierSpread: 450,
      pulsesPerChirp: 4,
      pulseDuration: 0.016,
      pulsePeriod: 0.036,
      chirpPeriod: 0.45,
      jitter: 0.1,
      restChance: 0.03,
      restDuration: [1, 5],
      distance: [0.25, 1],
      stereoWidth: 1,
      gain: 0.52,
    },
  },
  {
    id: "crickets-distant-chorus",
    label: "Crickets: distant chorus",
    category: "crickets",
    kind: "ambient",
    generator: "crickets",
    options: {
      voices: 24,
      carrier: 4400,
      carrierSpread: 600,
      pulsesPerChirp: 3,
      pulseDuration: 0.022,
      pulsePeriod: 0.04,
      chirpPeriod: 0.5,
      jitter: 0.2,
      restChance: 0.05,
      restDuration: [1, 4],
      distance: [0.1, 0.35],
      stereoWidth: 1,
      harmonic: 0.03,
      gain: 1.45,
    },
  },

  {
    id: "rain-light",
    label: "Light rain",
    category: "rain",
    kind: "ambient",
    generator: "rain",
    options: {
      hiss: { level: 0.15, highpass: 800, lowpass: 9000 },
      gusts: { depth: 0.1, rate: 0.2 },
      splashes: { rate: 30, level: [0.05, 0.35], decay: [0.0015, 0.006], band: [2000, 8000] },
      bubbles: {
        rate: 12,
        level: [0.03, 0.15],
        decay: [0.006, 0.02],
        frequency: [1800, 4500],
        rise: 0.4,
      },
      gain: 2.32,
    },
  },
  {
    id: "rain-heavy",
    label: "Heavy rain",
    category: "rain",
    kind: "ambient",
    generator: "rain",
    options: {
      hiss: { level: 0.6, highpass: 150, lowpass: 11_000 },
      gusts: { depth: 0.25, rate: 0.15 },
      splashes: { rate: 500, level: [0.02, 0.25], decay: [0.001, 0.005], band: [1000, 9000] },
      bubbles: { rate: 60, level: [0.02, 0.08], decay: [0.005, 0.015], frequency: [1500, 4000] },
      taps: { rate: 40, level: [0.05, 0.2], decay: [0.005, 0.015], frequency: [150, 400] },
      gain: 0.75,
    },
  },
  {
    id: "rain-tent",
    label: "Rain on a tent",
    category: "rain",
    kind: "ambient",
    generator: "rain",
    options: {
      hiss: { level: 0.2, highpass: 200, lowpass: 3000 },
      gusts: { depth: 0.15, rate: 0.2 },
      taps: { rate: 90, level: [0.1, 0.6], decay: [0.008, 0.025], frequency: [300, 900] },
      splashes: { rate: 90, level: [0.02, 0.1], decay: [0.0008, 0.002], band: [2500, 6000] },
      gain: 1.84,
    },
  },
  {
    id: "rain-roof",
    label: "Rain on a roof",
    category: "rain",
    kind: "ambient",
    generator: "rain",
    options: {
      hiss: { level: 0.5, highpass: 60, lowpass: 6000 },
      gusts: { depth: 0.2, rate: 0.15 },
      taps: { rate: 250, level: [0.05, 0.3], decay: [0.01, 0.03], frequency: [120, 400] },
      splashes: { rate: 250, level: [0.05, 0.2], decay: [0.001, 0.004], band: [1500, 5000] },
      drips: {
        rate: 1.5,
        level: [0.15, 0.3],
        decay: [0.02, 0.05],
        frequency: [900, 1600],
        regularity: 0.6,
      },
      muffle: 900,
      gain: 2.46,
    },
  },
]);
