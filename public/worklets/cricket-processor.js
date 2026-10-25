/**
 * AudioWorklet processor that synthesizes cricket song.
 *
 * Each voice is one insect: a near-pure tone (the carrier) switched on and off in
 * short pulses, grouped into chirps (or long trains for a trill). Voices get their
 * own carrier offset, timing jitter, stereo position, distance, and occasional
 * pauses, so a group never sounds mechanically in sync.
 *
 * Parameters come from `processorOptions` and fall back to DEFAULTS.
 *
 * Self-contained by design: see docs/decisions/0001-noise-worklet-in-public.md.
 * Globals provided by AudioWorkletGlobalScope: AudioWorkletProcessor,
 * registerProcessor, sampleRate.
 */

const DEFAULTS = {
  voices: 1,
  carrier: 4500, // Hz
  carrierSpread: 0, // ± Hz between voices
  pulsesPerChirp: 3,
  pulseDuration: 0.018, // s
  pulsePeriod: 0.04, // s, pulse start to pulse start
  chirpPeriod: 0.5, // s, chirp start to chirp start
  jitter: 0.05, // ± fraction applied to each chirp period
  restChance: 0, // chance after each chirp that the voice pauses
  restDuration: [2, 6], // s
  distance: [1, 1], // amplitude range per voice; lower sounds farther away
  stereoWidth: 0.8, // 0 = all centred, 1 = spread fully left to right
  harmonic: 0.1, // 2nd-harmonic amplitude relative to the carrier
  glide: 0.01, // fractional pitch drop across each pulse
  attack: 0.25, // fraction of each pulse spent rising; the rest decays
  gain: 1,
};

/**
 * Safety limiter: linear up to the knee, then eases toward ±1 instead of clipping,
 * so a rare peak (two loud events coinciding) is rounded off rather than squared off.
 */
const KNEE = 0.8;
function softLimit(x) {
  const magnitude = Math.abs(x);
  if (magnitude <= KNEE) return x;
  return Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((magnitude - KNEE) / (1 - KNEE)));
}

const TWO_PI = 2 * Math.PI;
const random = (min, max) => min + Math.random() * (max - min);

class CricketProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions = {} } = {}) {
    super();
    const options = { ...DEFAULTS, ...processorOptions };
    this.options = options;
    this.pulseLength = Math.round(options.pulseDuration * sampleRate);
    this.pulseSpacing = Math.round(options.pulsePeriod * sampleRate);
    this.voices = Array.from({ length: options.voices }, () => this.createVoice());
    this.stopped = false;
    this.port.onmessage = ({ data }) => {
      if (data?.type === "stop") {
        this.stopped = true;
      }
    };
  }

  createVoice() {
    const { voices, stereoWidth, distance, carrier, carrierSpread, chirpPeriod } = this.options;
    const pan = voices === 1 ? 0 : random(-1, 1) * stereoWidth;
    const angle = ((pan + 1) * Math.PI) / 4; // equal-power pan law
    const amplitude = random(distance[0], distance[1]);
    return {
      frequency: carrier + random(-1, 1) * carrierSpread,
      left: Math.cos(angle) * amplitude,
      right: Math.sin(angle) * amplitude,
      // Samples since the current chirp started; negative while resting. Starting at
      // a random negative offset keeps voices from chirping in unison.
      time: -Math.round(random(0, chirpPeriod) * sampleRate),
      period: Math.round(chirpPeriod * sampleRate),
      level: 1,
      phase: 0,
    };
  }

  startNextChirp(voice) {
    const { chirpPeriod, jitter, restChance, restDuration } = this.options;
    voice.time = 0;
    voice.period = Math.round(chirpPeriod * (1 + random(-jitter, jitter)) * sampleRate);
    voice.level = random(0.8, 1);
    if (Math.random() < restChance) {
      voice.time = -Math.round(random(restDuration[0], restDuration[1]) * sampleRate);
    }
  }

  /**
   * Pulse envelope (0–1) at a voice's time, or 0 between pulses. Also sets
   * `pulsePosition` (0–1 through the pulse) and `pulseStarted`. Returns a number
   * rather than an object so the audio thread doesn't allocate per sample.
   */
  envelopeAt(time) {
    if (time < 0) return 0;
    const pulse = Math.floor(time / this.pulseSpacing);
    if (pulse >= this.options.pulsesPerChirp) return 0;
    const offset = time - pulse * this.pulseSpacing;
    if (offset >= this.pulseLength) return 0;

    const position = offset / this.pulseLength;
    const { attack } = this.options;
    this.pulsePosition = position;
    this.pulseStarted = offset === 0;
    // Quick rise, slower fall, both raised-cosine so pulses start and end click-free.
    return position < attack
      ? Math.sin((Math.PI / 2) * (position / attack)) ** 2
      : Math.cos((Math.PI / 2) * ((position - attack) / (1 - attack))) ** 2;
  }

  process(_inputs, outputs) {
    if (this.stopped) {
      return false;
    }
    const output = outputs[0];
    const left = output[0];
    const right = output[1] ?? left;
    const { harmonic, glide, gain } = this.options;
    const normalize = gain / (1 + harmonic);
    left.fill(0);
    if (right !== left) right.fill(0);

    for (const voice of this.voices) {
      for (let i = 0; i < left.length; i++) {
        if (voice.time >= voice.period) {
          this.startNextChirp(voice);
        }
        const envelope = this.envelopeAt(voice.time);
        voice.time++;
        if (envelope === 0) continue;

        if (this.pulseStarted) voice.phase = 0;
        voice.phase += (TWO_PI * voice.frequency * (1 - glide * this.pulsePosition)) / sampleRate;
        if (voice.phase > TWO_PI) voice.phase -= TWO_PI;

        const tone = Math.sin(voice.phase) + harmonic * Math.sin(2 * voice.phase);
        const sample = tone * envelope * voice.level * normalize;
        left[i] += sample * voice.left;
        if (right !== left) right[i] += sample * voice.right;
      }
    }

    for (const channel of right === left ? [left] : [left, right]) {
      for (let i = 0; i < channel.length; i++) {
        channel[i] = softLimit(channel[i]);
      }
    }
    return true;
  }
}

registerProcessor("cricket-processor", CricketProcessor);
