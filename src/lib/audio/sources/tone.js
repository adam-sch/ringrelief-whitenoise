import { clampFrequency, rampParam } from "../params";

/**
 * A pure sine tone, used to find the frequency of the ringing.
 *
 * @param {BaseAudioContext} context
 * @param {{ frequency: number }} options frequency in Hz
 * @returns {import("./types").Source}
 */
export function createToneSource(context, { frequency }) {
  const oscillator = context.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.value = clampFrequency(frequency);
  oscillator.start();

  return {
    output: oscillator,
    setFrequency(hz) {
      rampParam(context, oscillator.frequency, clampFrequency(hz));
    },
    stop() {
      oscillator.stop();
      oscillator.disconnect();
    },
  };
}
