/** Length of the blend across the loop point. */
const BLEND_SECONDS = 0.02;
/** How much further back than that the loop may end, to find the best match. */
const SEARCH_SECONDS = 0.03;

/** @type {WeakMap<AudioBuffer, number>} */
const loopEnds = new WeakMap();

/**
 * Smooths the join of a looped recording, and says where the loop must now end.
 *
 * The files are prepared so that their end flows into their start, but the Opus codec
 * encodes both ends without knowing about each other, which can leave a faint tick at the
 * join. So the loop ends a few hundredths of a second early, and what would have played
 * there is blended into the start instead: the jump back lands on the very sample that
 * came next, and the outermost samples, where the codec is least exact, hardly count.
 *
 * Of the possible end points, the one whose waveform best matches the start is used, so
 * that hums and other steady tones don't dip or swell during the blend.
 *
 * Changes the buffer in place, once; asking again only returns the answer.
 *
 * @param {AudioBuffer} buffer a decoded recording that isn't playing yet
 * @returns {number} the loop end, in seconds
 */
export function smoothLoopSeam(buffer) {
  const known = loopEnds.get(buffer);
  if (known !== undefined) return known;

  const { length, sampleRate, numberOfChannels } = buffer;
  const blend = Math.round(BLEND_SECONDS * sampleRate);
  const search = Math.round(SEARCH_SECONDS * sampleRate);
  let loopEnd = buffer.duration;
  if (length > 4 * (blend + search)) {
    const channels = Array.from({ length: numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const { end, match } = findLoopEnd(channels, length, blend, search);
    for (const samples of channels) blendInto(samples, end, blend, match);
    loopEnd = end / sampleRate;
  }
  loopEnds.set(buffer, loopEnd);
  return loopEnd;
}

/**
 * @param {Float32Array[]} channels
 * @param {number} length
 * @param {number} blend
 * @param {number} search
 * @returns {{ end: number, match: number }} the end point, and how alike the sound after it
 *   and the sound at the start are: 0 (unrelated) to 1 (the same)
 */
function findLoopEnd(channels, length, blend, search) {
  let best = { end: length - blend, match: 0 };
  for (let end = length - blend; end >= length - blend - search; end--) {
    let product = 0;
    let headEnergy = 0;
    let tailEnergy = 0;
    for (const samples of channels) {
      for (let i = 0; i < blend; i++) {
        const head = samples[i];
        const tail = samples[end + i];
        product += head * tail;
        headEnergy += head * head;
        tailEnergy += tail * tail;
      }
    }
    const match = product / Math.sqrt(headEnergy * tailEnergy);
    if (match > best.match) best = { end, match }; // never true for silence (NaN)
  }
  return best;
}

/**
 * Fades from the samples after `end` to those at the start, keeping the loudness even.
 *
 * @param {Float32Array} samples
 * @param {number} end
 * @param {number} blend
 * @param {number} match see `findLoopEnd`
 */
function blendInto(samples, end, blend, match) {
  for (let i = 0; i < blend; i++) {
    const head = (1 - Math.cos((Math.PI * i) / blend)) / 2;
    const tail = 1 - head;
    // The loudness of the sum of two sounds depends on how alike they are.
    const level = Math.sqrt(head * head + tail * tail + 2 * match * head * tail);
    samples[i] = (samples[i] * head + samples[end + i] * tail) / level;
  }
}
