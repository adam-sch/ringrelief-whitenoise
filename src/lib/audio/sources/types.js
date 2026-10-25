/**
 * Shared JSDoc types for audio sources. This module has no runtime exports.
 *
 * @typedef {"white" | "pink" | "brown"} NoiseColor
 * @typedef {"crickets" | "rain"} AmbientGenerator
 * @typedef {"none" | "bandpass" | "notch"} FilterType
 * @typedef {{ type: FilterType, frequency?: number }} FilterSettings
 *
 * @typedef {object} Source
 * @property {AudioNode} output node to connect onward
 * @property {(hz: number) => void} setFrequency
 * @property {() => void} stop releases the source's nodes; it cannot be restarted
 *
 * @typedef {Source & { setFilter: (settings: FilterSettings) => void }} FilterableSource
 */

export {};
