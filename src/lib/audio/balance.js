import { clamp, rampParam } from "./params";

/**
 * Maps a balance position to per-side gains, like the balance control on an
 * amplifier: turning toward one side lowers the other, and the favoured side stays
 * at full level. Linear in amplitude, so halfway to one side lowers the other by 6 dB
 * and the far end silences it.
 *
 * @param {number} balance −1 (left only) to 1 (right only); 0 is centred
 * @returns {{ left: number, right: number }} gains, 0–1
 */
export function balanceToGains(balance) {
  if (!Number.isFinite(balance)) {
    throw new RangeError(`balance must be a finite number, got ${balance}`);
  }
  const position = clamp(balance, -1, 1);
  return { left: Math.min(1, 1 - position), right: Math.min(1, 1 + position) };
}

/**
 * A stereo balance stage: input → split → per-side gain → merge.
 *
 * Not a StereoPannerNode: given stereo input, panning folds one channel into the
 * other, which would collapse the independent left/right noise channels. This keeps
 * them separate and only changes their levels.
 *
 * @param {BaseAudioContext} context
 * @param {number} [initialBalance]
 */
export function createBalance(context, initialBalance = 0) {
  const input = context.createGain();
  // Mono sources (the tone) are copied to both sides; stereo passes through.
  input.channelCount = 2;
  input.channelCountMode = "explicit";
  input.channelInterpretation = "speakers";

  const splitter = context.createChannelSplitter(2);
  const left = context.createGain();
  const right = context.createGain();
  const merger = context.createChannelMerger(2);

  input.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);
  left.connect(merger, 0, 0);
  right.connect(merger, 0, 1);

  const initial = balanceToGains(initialBalance);
  left.gain.value = initial.left;
  right.gain.value = initial.right;

  return {
    input,
    output: merger,
    /**
     * @param {number} balance −1 to 1
     * @param {number} [timeConstant] seconds
     */
    setBalance(balance, timeConstant) {
      const gains = balanceToGains(balance);
      rampParam(context, left.gain, gains.left, timeConstant);
      rampParam(context, right.gain, gains.right, timeConstant);
    },
    disconnect() {
      [input, splitter, left, right, merger].forEach((node) => node.disconnect());
    },
  };
}
