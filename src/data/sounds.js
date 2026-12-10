/**
 * The sounds the mixer offers. Labels are factual names only.
 *
 * @typedef {{ id: string, label: string, kind: "noise", color: import("@/lib/audio/sources/types").NoiseColor }} NoiseSound
 * @typedef {{ id: string, label: string, kind: "tone" }} ToneSound
 *
 * A recording's `credit` names its source and license; the app lists every credit.
 * @typedef {{ title: string, author: string, url: string, license: "CC0-1.0" | "CC-BY-3.0" | "CC-BY-4.0" }} Credit
 * @typedef {{ id: string, label: string, kind: "recording", url: string, credit: Credit }} RecordingSound
 *
 * @typedef {NoiseSound | ToneSound | RecordingSound} Sound
 */

/** @type {readonly Sound[]} */
export const SOUNDS = Object.freeze([
  { id: "white-noise", label: "White noise", kind: "noise", color: "white" },
  { id: "pink-noise", label: "Pink noise", kind: "noise", color: "pink" },
  { id: "brown-noise", label: "Brown noise", kind: "noise", color: "brown" },
  { id: "tone", label: "Pure tone", kind: "tone" },
]);
