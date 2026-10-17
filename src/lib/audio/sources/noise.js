import { FILTER_TYPES, NOISE_COLORS, NOISE_PROCESSOR_NAME } from "../constants";
import { clampFrequency, rampParam } from "../params";

/**
 * Generated noise with an optional filter that "tunes" it to a frequency:
 * band-pass centres the noise on it, notch removes it.
 *
 * Graph: generator → [filter] → output. `output` is a fixed unity-gain node so
 * the filter can be bypassed without the caller having to reconnect anything.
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
  const filterNode = context.createBiquadFilter();
  const output = context.createGain();
  filterNode.connect(output);

  /** @type {import("./types").FilterType | undefined} */
  let filterType;
  /** @type {number | undefined} */
  let filterFrequency;

  function setFrequency(hz) {
    const isFirstValue = filterFrequency === undefined;
    filterFrequency = clampFrequency(hz);
    if (isFirstValue) {
      filterNode.frequency.value = filterFrequency;
    } else {
      rampParam(context, filterNode.frequency, filterFrequency);
    }
  }

  /**
   * Switching type changes the sound instantly; callers that want a smooth
   * transition should fade the channel around the change.
   *
   * @param {import("./types").FilterSettings} settings
   */
  function setFilter({ type, frequency }) {
    if (!FILTER_TYPES.includes(type)) {
      throw new Error(`Unknown filter type "${type}"`);
    }
    if (frequency !== undefined) {
      setFrequency(frequency);
    }
    if (type !== "none" && filterFrequency === undefined) {
      throw new Error(`A frequency is required to use a ${type} filter`);
    }
    if (type === filterType) {
      return;
    }

    generator.disconnect();
    if (type === "none") {
      generator.connect(output);
    } else {
      filterNode.type = type;
      generator.connect(filterNode);
    }
    filterType = type;
  }

  setFilter(filter);

  return {
    output,
    setFrequency,
    setFilter,
    stop() {
      // Lets the processor return false from process() so it can be garbage-collected.
      generator.port.postMessage({ type: "stop" });
      generator.disconnect();
      filterNode.disconnect();
      output.disconnect();
    },
  };
}
