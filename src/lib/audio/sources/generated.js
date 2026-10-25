import { FILTER_TYPES } from "../constants";
import { clampFrequency, rampParam } from "../params";

/**
 * A sound produced by an AudioWorklet processor, with an optional filter that
 * "tunes" it to a frequency: band-pass centres the sound on it, notch removes it.
 * Noise colors and ambient sounds are both built on this.
 *
 * Graph: generator → [filter] → output. `output` is a fixed unity-gain node so
 * the filter can be bypassed without the caller having to reconnect anything.
 *
 * @param {BaseAudioContext} context must already have the processor's module loaded
 * @param {object} options
 * @param {string} options.processorName as registered by the worklet
 * @param {object} options.processorOptions passed to the processor's constructor
 * @param {import("./types").FilterSettings} [options.filter]
 * @param {string} options.label names the sound in error messages
 * @returns {import("./types").FilterableSource}
 */
export function createGeneratedSource(
  context,
  { processorName, processorOptions, filter = { type: "none" }, label },
) {
  const generator = new AudioWorkletNode(context, processorName, {
    numberOfInputs: 0,
    // Stereo: processors generate the sides independently so sounds feel spacious
    // rather than centred in the head.
    outputChannelCount: [2],
    processorOptions,
  });
  // Errors thrown inside the worklet surface here, not as exceptions on this thread.
  generator.addEventListener("processorerror", (event) => {
    console.error(`${label} processor failed`, event);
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
