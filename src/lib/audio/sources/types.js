/**
 * Shared JSDoc types for audio sources. This module has no runtime exports.
 *
 * @typedef {"white" | "pink" | "brown"} NoiseColor
 * @typedef {"none" | "bandpass" | "notch"} FilterType
 * @typedef {"narrow" | "medium" | "wide"} FilterWidth
 * @typedef {{ type: FilterType, frequency?: number, width?: FilterWidth }} FilterSettings
 *
 * @typedef {object} Source
 * @property {AudioNode} output node to connect onward
 * @property {(hz: number) => void} setFrequency
 * @property {() => void} stop releases the source's nodes; it cannot be restarted
 *
 * A source without a pitch of its own (noise, recordings): `setFrequency` tunes its filter.
 * @typedef {Source & { setFilter: (settings: FilterSettings) => void }} NoiseSource
 */

export {};
