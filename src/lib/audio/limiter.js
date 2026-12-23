import { LIMITER, LIMITER_MAKE_UP_DB } from "./constants";
import { dbToGain } from "./params";

/**
 * A safety limiter for the final output: many sounds at once, or a sudden peak in a
 * recording, can't get much louder than its threshold. Below that it changes nothing.
 *
 * `DynamicsCompressorNode` always adds make-up gain, which can't be turned off; the trim
 * after it takes that back out. See ADR 0007.
 *
 * Graph: compressor → trim.
 *
 * @param {BaseAudioContext} context
 * @returns {{ input: AudioNode, output: AudioNode }}
 */
export function createLimiter(context) {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = LIMITER.threshold;
  compressor.knee.value = LIMITER.knee;
  compressor.ratio.value = LIMITER.ratio;
  compressor.attack.value = LIMITER.attack;
  compressor.release.value = LIMITER.release;
  const trim = context.createGain();
  trim.gain.value = dbToGain(-LIMITER_MAKE_UP_DB);
  compressor.connect(trim);
  return { input: compressor, output: trim };
}
