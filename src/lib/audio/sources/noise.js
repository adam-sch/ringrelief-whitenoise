import { NOISE_COLORS, NOISE_PROCESSOR_NAME } from "../constants";
import { createGeneratedSource } from "./generated";

/**
 * White, pink, or brown noise, with the optional pitch filter.
 *
 * @param {BaseAudioContext} context must already have the noise worklet module loaded
 * @param {{ color: import("./types").NoiseColor, filter?: import("./types").FilterSettings }} options
 * @returns {import("./types").FilterableSource}
 */
export function createNoiseSource(context, { color, filter }) {
  if (!NOISE_COLORS.includes(color)) {
    throw new Error(`Unknown noise color "${color}"`);
  }
  return createGeneratedSource(context, {
    processorName: NOISE_PROCESSOR_NAME,
    processorOptions: { color },
    filter,
    label: `${color} noise`,
  });
}
