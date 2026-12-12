import { FILTER_TYPES, FILTER_WIDTHS } from "../constants";
import { clampFrequency, rampParam } from "../params";

/**
 * An optional filter that "tunes" a broadband sound to a frequency: band-pass centres
 * the sound on it, notch removes it. Shared by every source that has no pitch of its
 * own (generated noise, recordings).
 *
 * Graph: input → [filter] → output. Both ends are fixed unity-gain nodes, so the filter
 * can be bypassed or switched without the caller reconnecting anything.
 *
 * @param {BaseAudioContext} context
 * @param {import("./types").FilterSettings} [initial]
 */
export function createFilterStage(context, initial = { type: "none" }) {
  const input = context.createGain();
  const filterNode = context.createBiquadFilter();
  const output = context.createGain();
  filterNode.connect(output);

  /** @type {import("./types").FilterType | undefined} */
  let filterType;
  /** @type {number | undefined} */
  let filterFrequency;
  /** @type {import("./types").FilterWidth} */
  let filterWidth = "medium";
  filterNode.Q.value = FILTER_WIDTHS.medium;

  /** @param {import("./types").FilterWidth} width */
  function setWidth(width) {
    if (!(width in FILTER_WIDTHS)) {
      throw new Error(`Unknown filter width "${width}"`);
    }
    if (width === filterWidth) return;
    filterWidth = width;
    rampParam(context, filterNode.Q, FILTER_WIDTHS[width]);
  }

  /** @param {number} hz */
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
  function setFilter({ type, frequency, width }) {
    if (!FILTER_TYPES.includes(type)) {
      throw new Error(`Unknown filter type "${type}"`);
    }
    if (frequency !== undefined) {
      setFrequency(frequency);
    }
    if (width !== undefined) {
      setWidth(width);
    }
    if (type !== "none" && filterFrequency === undefined) {
      throw new Error(`A frequency is required to use a ${type} filter`);
    }
    if (type === filterType) {
      return;
    }

    input.disconnect();
    if (type === "none") {
      input.connect(output);
    } else {
      filterNode.type = type;
      input.connect(filterNode);
    }
    filterType = type;
  }

  setFilter(initial);

  return {
    input,
    output,
    setFrequency,
    setFilter,
    disconnect() {
      input.disconnect();
      filterNode.disconnect();
      output.disconnect();
    },
  };
}
