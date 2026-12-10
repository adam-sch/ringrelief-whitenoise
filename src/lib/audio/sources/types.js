/**
 * Shared JSDoc types for audio sources. This module has no runtime exports.
 *
 * @typedef {"white" | "pink" | "brown"} NoiseColor
 * @typedef {"none" | "bandpass" | "notch"} FilterType
 * @typedef {{ type: FilterType, frequency?: number }} FilterSettings
 *
 * @typedef {object} Source
 * @property {AudioNode} output node to connect onward
 * @property {(hz: number) => void} setFrequency
 * @property {() => void} stop releases the source's nodes; it cannot be restarted
 *
 * @typedef {Source & { setFilter: (settings: FilterSettings) => void }} NoiseSource
 *
 * A recorded loop has no pitch to set.
 * @typedef {{ output: AudioNode, stop: () => void }} RecordingSource
 */

export {};
