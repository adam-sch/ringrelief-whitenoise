import { FADE_TIME_CONSTANT, MAX_SHIFT_SEMITONES, SHIFT_TIME_CONSTANT } from "../constants";
import { clamp, rampParam } from "../params";
import { createFilterStage } from "./filter";

/**
 * A recorded loop. The buffer arrives asynchronously (fetch + decode), so the source
 * is usable at once and starts sounding when the buffer is ready.
 *
 * `AudioBufferSourceNode` with `loop = true` repeats the buffer sample-accurately, so
 * the loop itself adds no gap; the file must be prepared so that its end flows into its
 * start (see ADR 0003).
 *
 * Graph: buffer source → fade → filter stage → output. The fade opens when playback
 * starts, because the channel's own fade-in has usually finished by the time the buffer
 * has loaded. Like noise, a recording can be band-passed or notched (see `filter.js`).
 *
 * Pitch shifting changes the playback rate, so the sound also gets faster or slower,
 * like a tape played at another speed. That keeps it free of the warbling artifacts of
 * shifting pitch alone, and for rhythmic sounds such as crickets the faster chirp
 * matches the higher pitch.
 *
 * @param {BaseAudioContext} context
 * @param {Promise<AudioBuffer>} buffer
 * @param {object} [options]
 * @param {import("./types").FilterSettings} [options.filter]
 * @param {number} [options.shift] semitones, −12 to 12
 * @param {(error: unknown) => void} [options.onError]
 * @param {() => number} [options.random] picks the start position (injectable for tests)
 * @returns {import("./types").NoiseSource & { setShift: (semitones: number) => void }}
 */
export function createRecordingSource(
  context,
  buffer,
  { filter, shift = 0, onError, random = Math.random } = {},
) {
  let rate = shiftToRate(shift);
  const fade = context.createGain();
  fade.gain.value = 0;
  const stage = createFilterStage(context, filter);
  fade.connect(stage.input);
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
      player.playbackRate.value = rate; // before start(), so nothing can click
      player.connect(fade);
      // Start somewhere different each time, so the same few seconds don't always open
      // the session.
      player.start(0, random() * audioBuffer.duration);
      rampParam(context, fade.gain, 1, FADE_TIME_CONSTANT);
    },
    (error) => {
      if (!stopped) {
        onError?.(error);
      }
    },
  );

  return {
    output: stage.output,
    setFrequency: stage.setFrequency,
    setFilter: stage.setFilter,
    /** @param {number} semitones −12 to 12 */
    setShift(semitones) {
      rate = shiftToRate(semitones);
      if (player) {
        rampParam(context, player.playbackRate, rate, SHIFT_TIME_CONSTANT);
      }
    },
    stop() {
      stopped = true;
      player?.stop();
      player?.disconnect();
      fade.disconnect();
      stage.disconnect();
    },
  };
}

/**
 * @param {number} semitones clamped to ±MAX_SHIFT_SEMITONES
 * @returns {number} playback rate: 2 is an octave up, 0.5 an octave down
 */
export function shiftToRate(semitones) {
  return 2 ** (clamp(semitones, -MAX_SHIFT_SEMITONES, MAX_SHIFT_SEMITONES) / 12);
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
