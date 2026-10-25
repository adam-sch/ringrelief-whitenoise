import { AMBIENT_PROCESSORS } from "../constants";
import { createGeneratedSource } from "./generated";

/**
 * A synthesized ambient sound (crickets, rain), with the optional pitch filter.
 *
 * @param {BaseAudioContext} context must already have the generator's worklet module loaded
 * @param {object} options
 * @param {import("./types").AmbientGenerator} options.generator
 * @param {object} [options.options] preset parameters, passed to the processor as-is
 * @param {import("./types").FilterSettings} [options.filter]
 * @returns {import("./types").FilterableSource}
 */
export function createAmbientSource(context, { generator, options = {}, filter }) {
  const processorName = AMBIENT_PROCESSORS[generator];
  if (!processorName) {
    throw new Error(`Unknown ambient generator "${generator}"`);
  }
  return createGeneratedSource(context, {
    processorName,
    processorOptions: options,
    filter,
    label: generator,
  });
}
