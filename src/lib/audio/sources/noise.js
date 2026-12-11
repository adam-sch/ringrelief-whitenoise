import { NOISE_COLORS, NOISE_PROCESSOR_NAME } from "../constants";
import { createFilterStage } from "./filter";

/**
 * Generated noise with an optional band-pass or notch filter (see `filter.js`).
 *
 * Graph: generator → filter stage → output.
 *
 * @param {BaseAudioContext} context must already have the noise worklet module loaded
 * @param {{ color: import("./types").NoiseColor, filter?: import("./types").FilterSettings }} options
 * @returns {import("./types").NoiseSource}
 */
export function createNoiseSource(context, { color, filter = { type: "none" } }) {
  if (!NOISE_COLORS.includes(color)) {
    throw new Error(`Unknown noise color "${color}"`);
  }

  const generator = new AudioWorkletNode(context, NOISE_PROCESSOR_NAME, {
    numberOfInputs: 0,
    // Stereo with an independent generator per channel, so the noise sounds spacious
    // rather than centred in the head.
    outputChannelCount: [2],
    processorOptions: { color },
  });
  // Errors thrown inside the worklet surface here, not as exceptions on this thread.
  generator.addEventListener("processorerror", (event) => {
    console.error(`Noise processor (${color}) failed`, event);
  });
  const stage = createFilterStage(context, filter);
  generator.connect(stage.input);

  return {
    output: stage.output,
    setFrequency: stage.setFrequency,
    setFilter: stage.setFilter,
    stop() {
      // Lets the processor return false from process() so it can be garbage-collected.
      generator.port.postMessage({ type: "stop" });
      generator.disconnect();
      stage.disconnect();
    },
  };
}
