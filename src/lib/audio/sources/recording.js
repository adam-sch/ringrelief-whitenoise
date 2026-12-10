import { FADE_TIME_CONSTANT } from "../constants";
import { rampParam } from "../params";

/**
 * A recorded loop. The buffer arrives asynchronously (fetch + decode), so the source
 * is usable at once and starts sounding when the buffer is ready.
 *
 * `AudioBufferSourceNode` with `loop = true` repeats the buffer sample-accurately, so
 * the loop itself adds no gap; the file must be prepared so that its end flows into its
 * start (see ADR 0003).
 *
 * Graph: buffer source → output. `output` fades in when playback starts, because the
 * channel's own fade-in has usually finished by the time the buffer has loaded.
 *
 * @param {BaseAudioContext} context
 * @param {Promise<AudioBuffer>} buffer
 * @param {{ onError?: (error: unknown) => void, random?: () => number }} [options]
 *   `random` picks the start position (injectable for tests)
 * @returns {import("./types").RecordingSource}
 */
export function createRecordingSource(context, buffer, { onError, random = Math.random } = {}) {
  const output = context.createGain();
  output.gain.value = 0;
  /** @type {AudioBufferSourceNode | null} */
  let player = null;
  let stopped = false;

  buffer.then(
    (audioBuffer) => {
      if (stopped) {
        return;
      }
      player = context.createBufferSource();
      player.buffer = audioBuffer;
      player.loop = true;
      player.connect(output);
      // Start somewhere different each time, so the same few seconds don't always open
      // the session.
      player.start(0, random() * audioBuffer.duration);
      rampParam(context, output.gain, 1, FADE_TIME_CONSTANT);
    },
    (error) => {
      if (!stopped) {
        onError?.(error);
      }
    },
  );

  return {
    output,
    stop() {
      stopped = true;
      player?.stop();
      player?.disconnect();
      output.disconnect();
    },
  };
}

/**
 * Fetches and decodes audio files, once per URL. A failed load is forgotten so a
 * later request can retry it.
 *
 * Decoded buffers are uncompressed (about 23 MB per stereo minute at 48 kHz), so the
 * cache belongs to one AudioContext and goes away with it.
 *
 * @param {BaseAudioContext} context
 * @param {(url: string) => Promise<ArrayBuffer>} [fetchArrayBuffer] injectable for tests
 */
export function createBufferLoader(context, fetchArrayBuffer = defaultFetchArrayBuffer) {
  /** @type {Map<string, Promise<AudioBuffer>>} */
  const cache = new Map();

  /** @param {string} url */
  return function load(url) {
    let pending = cache.get(url);
    if (!pending) {
      pending = fetchArrayBuffer(url).then((data) => context.decodeAudioData(data));
      pending.catch(() => cache.delete(url));
      cache.set(url, pending);
    }
    return pending;
  };
}

/** @param {string} url */
async function defaultFetchArrayBuffer(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url} (HTTP ${response.status})`);
  }
  return response.arrayBuffer();
}
