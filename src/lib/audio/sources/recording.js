import { smoothLoopSeam } from "../loop-seam";
import {
  FADE_TIME_CONSTANT,
  IDLE_BUFFERS_KEPT,
  MAX_SHIFT_SEMITONES,
  SHIFT_TIME_CONSTANT,
} from "../constants";
import { clamp, dbToGain, rampParam } from "../params";
import { createFilterStage } from "./filter";

/**
 * A recorded loop. The buffer arrives asynchronously (fetch + decode), so the source
 * is usable at once and starts sounding when the buffer is ready.
 *
 * `AudioBufferSourceNode` with `loop = true` repeats the buffer sample-accurately, so
 * the loop itself adds no gap; the file must be prepared so that its end flows into its
 * start (see ADR 0003), and `smoothLoopSeam` removes what the codec leaves at the join.
 *
 * Graph: buffer source → fade → filter stage → output. The fade opens when playback
 * starts, because the channel's own fade-in has usually finished by the time the buffer
 * has loaded; it opens to the recording's own trim (`gainDb`), which evens out how loud
 * different recordings are. Like noise, a recording can be band-passed or notched (see `filter.js`).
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
 * @param {number} [options.gainDb] fixed level cut for this recording, in dB; never a boost,
 *   so the volume the user set stays the most it can reach
 * @param {(error: unknown) => void} [options.onError]
 * @param {() => number} [options.random] picks the start position (injectable for tests)
 * @returns {import("./types").NoiseSource & { setShift: (semitones: number) => void }}
 */
export function createRecordingSource(
  context,
  buffer,
  { filter, shift = 0, gainDb = 0, onError, random = Math.random } = {},
) {
  let rate = shiftToRate(shift);
  const trim = dbToGain(Math.min(gainDb, 0));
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
      const loopEnd = smoothLoopSeam(audioBuffer);
      player.loopEnd = loopEnd;
      player.playbackRate.value = rate; // before start(), so nothing can click
      player.connect(fade);
      // Start somewhere different each time, so the same few seconds don't always open
      // the session.
      player.start(0, random() * loopEnd);
      rampParam(context, fade.gain, trim, FADE_TIME_CONSTANT);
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
      player = null; // lets go of the decoded buffer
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
 * Fetches and decodes audio files, and shares each one between everything that uses it.
 *
 * Decoded buffers are uncompressed (about 23 MB per stereo minute at 48 kHz), so only
 * those in use are kept, plus the `IDLE_BUFFERS_KEPT` released most recently. A failed
 * load is forgotten, so a later request tries again. The cache belongs to one
 * AudioContext and goes away with it.
 *
 * @param {BaseAudioContext} context
 * @param {(url: string) => Promise<ArrayBuffer>} [fetchArrayBuffer] injectable for tests
 */
export function createBufferCache(context, fetchArrayBuffer = defaultFetchArrayBuffer) {
  /** @typedef {{ url: string, users: number, buffer: Promise<AudioBuffer> }} Entry */
  /** @type {Map<string, Entry>} */
  const entries = new Map();
  /** Entries nobody uses, oldest release first. */
  /** @type {Entry[]} */
  let idle = [];

  /** @param {Entry} entry */
  const isKept = (entry) => entries.get(entry.url) === entry;

  /** @param {Entry} entry */
  function forget(entry) {
    // The URL may have been requested again since; that newer entry stays.
    if (isKept(entry)) entries.delete(entry.url);
    idle = idle.filter((other) => other !== entry);
  }

  /** @param {string} url */
  function createEntry(url) {
    /** @type {Entry} */
    const entry = { url, users: 0, buffer: null };
    entries.set(url, entry);
    entry.buffer = fetchArrayBuffer(url).then((data) => {
      if (!isKept(entry)) {
        throw new Error(`${url} is no longer needed`); // saves decoding it; nobody is listening
      }
      return context.decodeAudioData(data);
    });
    entry.buffer.catch(() => forget(entry));
    return entry;
  }

  return {
    /**
     * @param {string} url
     * @returns {{ buffer: Promise<AudioBuffer>, release: () => void }} call `release` once
     *   the buffer is no longer used; calling it before the buffer has loaded is fine
     */
    acquire(url) {
      const entry = entries.get(url) ?? createEntry(url);
      entry.users += 1;
      idle = idle.filter((other) => other !== entry);
      let released = false;
      return {
        buffer: entry.buffer,
        release() {
          if (released) return;
          released = true;
          entry.users -= 1;
          if (entry.users > 0 || !isKept(entry)) return;
          idle.push(entry);
          idle.slice(0, -IDLE_BUFFERS_KEPT).forEach(forget);
        },
      };
    },
  };
}

/** @param {string} url */
async function defaultFetchArrayBuffer(url) {
  const response = await fetch(url).catch(() => {
    // The browser's own words ("Failed to fetch") say nothing to a listener.
    throw new Error("no connection");
  });
  if (!response.ok) {
    throw new Error(`Could not load ${url} (HTTP ${response.status})`);
  }
  return response.arrayBuffer();
}
