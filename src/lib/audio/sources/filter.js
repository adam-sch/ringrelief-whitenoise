import {
  FADE_TIME_CONSTANT,
  FILTER_SWITCH_MS,
  FILTER_SWITCH_TIME_CONSTANT,
  FILTER_TYPES,
  FILTER_WIDTHS,
} from "../constants";
import { clampFrequency, rampParam } from "../params";

/**
 * An optional filter that "tunes" a broadband sound to a frequency: band-pass centres
 * the sound on it, notch removes it. Shared by every source that has no pitch of its
 * own (generated noise, recordings).
 *
 * Graph: input → [filter] → output. Both ends are fixed gain nodes, so the filter can be
 * bypassed or switched without the caller reconnecting anything. The output is at unity
 * except while the filter is being switched.
 *
 * @param {BaseAudioContext} context
 * @param {import("./types").FilterSettings} [initial]
 */
export function createFilterStage(context, initial = { type: "none" }) {
  const input = context.createGain();
  const filterNode = context.createBiquadFilter();
  const output = context.createGain();
  filterNode.connect(output);

  /** The filter connected now. */
  /** @type {import("./types").FilterType} */
  let connectedType;
  /** The filter last asked for; differs from the connected one only during a switch. */
  /** @type {import("./types").FilterType} */
  let wantedType;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let switchTimer = null;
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

  /** Reconnects the nodes for `wantedType`. The output must be silent, or not playing yet. */
  function connectWanted() {
    if (wantedType === connectedType) return;
    input.disconnect();
    if (wantedType === "none") {
      input.connect(output);
    } else {
      filterNode.type = wantedType;
      input.connect(filterNode);
    }
    connectedType = wantedType;
  }

  /**
   * Switching type can change the level a lot, at once, so it happens behind a short dip:
   * fade out, switch, fade back in. Switching again during the fade-out only changes
   * what it switches to.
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
    if (type === wantedType) {
      return;
    }

    wantedType = type;
    if (connectedType === undefined) {
      connectWanted(); // creation: nothing is playing through this stage yet
      return;
    }
    if (switchTimer !== null) {
      return;
    }
    rampParam(context, output.gain, 0, FILTER_SWITCH_TIME_CONSTANT);
    switchTimer = setTimeout(() => {
      switchTimer = null;
      connectWanted();
      rampParam(context, output.gain, 1, FADE_TIME_CONSTANT);
    }, FILTER_SWITCH_MS);
  }

  setFilter(initial);

  return {
    input,
    output,
    setFrequency,
    setFilter,
    disconnect() {
      clearTimeout(switchTimer);
      input.disconnect();
      filterNode.disconnect();
      output.disconnect();
    },
  };
}
