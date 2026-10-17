/**
 * The sounds the mixer offers. Labels are factual names only.
 *
 * @typedef {{ id: string, label: string, kind: "noise", color: import("@/lib/audio/sources/types").NoiseColor }} NoiseSound
 * @typedef {{ id: string, label: string, kind: "tone" }} ToneSound
 * @typedef {NoiseSound | ToneSound} Sound
 */

/** @type {readonly Sound[]} */
export const SOUNDS = Object.freeze([
  { id: "white-noise", label: "White noise", kind: "noise", color: "white" },
  { id: "pink-noise", label: "Pink noise", kind: "noise", color: "pink" },
  { id: "brown-noise", label: "Brown noise", kind: "noise", color: "brown" },
  { id: "tone", label: "Pure tone", kind: "tone" },
]);
