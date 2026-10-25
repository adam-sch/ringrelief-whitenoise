/**
 * AudioWorklet processor that synthesizes rain.
 *
 * Layers, each optional:
 *  - hiss: band-limited noise, the wash of many distant drops
 *  - splashes: short filtered noise bursts, drops hitting hard ground or leaves
 *  - bubbles: decaying sine with rising pitch, drops landing in water
 *  - taps: a drop exciting a resonant surface (tent fabric, a roof)
 *  - drips: a slower, more regular plink, like a gutter dripping outside
 * plus slow "gusts" that swell and ease the level, and an optional muffle
 * (low-pass) for hearing rain from indoors. Drips bypass the muffle.
 *
 * Every event gets a random stereo position; hiss uses independent noise per side.
 * Parameters come from `processorOptions` and fall back to DEFAULTS.
 *
 * Self-contained by design: see docs/decisions/0001-noise-worklet-in-public.md.
 * Globals provided by AudioWorkletGlobalScope: AudioWorkletProcessor,
 * registerProcessor, sampleRate.
 */

/** Ranges are [min, max]; rates are events per second; times are seconds; frequencies Hz. */
const DEFAULTS = {
  gain: 1,
  hiss: { level: 0, highpass: 300, lowpass: 8000 },
  gusts: { depth: 0, rate: 0.2 },
  splashes: { rate: 0, level: [0.1, 0.5], decay: [0.002, 0.008], band: [1500, 6000] },
  bubbles: {
    rate: 0,
    level: [0.05, 0.2],
    decay: [0.008, 0.025],
    frequency: [1500, 4000],
    rise: 0.3,
  },
  taps: { rate: 0, level: [0.1, 0.5], decay: [0.01, 0.03], frequency: [200, 600] },
  drips: {
    rate: 0,
    level: [0.1, 0.3],
    decay: [0.02, 0.05],
    frequency: [900, 1600],
    regularity: 0.5,
  },
  muffle: 0, // low-pass cutoff in Hz; 0 = off
};

/** Above this, new events are dropped rather than overloading the audio thread. */
const MAX_EVENTS = 128;
/** Events end once their decay has fallen about 60 dB. */
const DECAY_LENGTHS = 7;

/** Rain event types spawned at random (Poisson) times. Drips are scheduled separately. */
const RANDOM_EVENTS = ["splashes", "bubbles", "taps"];
const LAYERS = ["hiss", "gusts", "splashes", "bubbles", "taps", "drips"];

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
const randomIn = ([min, max]) => random(min, max);
const noise = () => Math.random() * 2 - 1;
/** Coefficient for a one-pole low-pass: y += a * (x - y). */
const onePole = (cutoff) => 1 - Math.exp((-TWO_PI * cutoff) / sampleRate);

function mergeOptions(options) {
  const merged = { ...DEFAULTS, ...options };
  for (const layer of LAYERS) {
    merged[layer] = { ...DEFAULTS[layer], ...options[layer] };
  }
  return merged;
}

/** Equal-power stereo gains for a random position. */
function randomPan() {
  const angle = random(0, Math.PI / 2);
  return { left: Math.cos(angle), right: Math.sin(angle) };
}

class RainProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions = {} } = {}) {
    super();
    const o = mergeOptions(processorOptions);
    this.o = o;

    this.hissHighpass = onePole(o.hiss.highpass);
    this.hissLowpass = onePole(o.hiss.lowpass);
    // Two filter states (high-pass tracker, low-pass) per side.
    this.hissState = [0, 0, 0, 0];

    this.muffle = o.muffle > 0 ? onePole(o.muffle) : 0;
    // Two cascaded one-pole stages per side (12 dB/octave).
    this.muffleState = [0, 0, 0, 0];

    this.gust = 0;
    this.gustTarget = 0;
    this.gustCountdown = 0;
    this.gustSmoothing = onePole(o.gusts.rate);

    this.events = [];
    this.drips = [];
    this.countdown = {
      splashes: this.nextInterval(o.splashes.rate),
      bubbles: this.nextInterval(o.bubbles.rate),
      taps: this.nextInterval(o.taps.rate),
      drips: this.nextDripInterval(),
    };

    this.stopped = false;
    this.port.onmessage = ({ data }) => {
      if (data?.type === "stop") {
        this.stopped = true;
      }
    };
  }

  /** Samples until the next event of a Poisson process (random, independent arrivals). */
  nextInterval(rate) {
    return rate > 0 ? Math.ceil((-Math.log(1 - Math.random()) / rate) * sampleRate) : Infinity;
  }

  /** Drips are more regular than rain: the mean interval with ±(1 − regularity) jitter. */
  nextDripInterval() {
    const { rate, regularity } = this.o.drips;
    if (rate <= 0) return Infinity;
    const jitter = 1 - regularity;
    return Math.ceil((1 / rate) * (1 + random(-jitter, jitter)) * sampleRate);
  }

  spawn(type, list = this.events) {
    if (this.events.length + this.drips.length >= MAX_EVENTS) return;
    const settings = this.o[type];
    const decay = randomIn(settings.decay) * sampleRate;
    const event = {
      type,
      time: 0,
      length: Math.ceil(decay * DECAY_LENGTHS),
      damping: Math.exp(-1 / decay),
      envelope: 1, // multiplied by `damping` every sample: cheaper than a power per sample
      amplitude: randomIn(settings.level),
      ...randomPan(),
    };

    if (type === "splashes") {
      // State-variable band-pass around a random centre frequency.
      event.f = 2 * Math.sin((Math.PI * randomIn(settings.band)) / sampleRate);
      event.low = 0;
      event.band = 0;
    } else if (type === "bubbles" || type === "drips") {
      event.frequency = randomIn(settings.frequency);
      event.rise = type === "bubbles" ? settings.rise : 0.1;
      event.phase = 0;
    } else if (type === "taps") {
      // Two-pole resonator, normalized so an impulse peaks near 1.
      const omega = (TWO_PI * randomIn(settings.frequency)) / sampleRate;
      event.a1 = 2 * event.damping * Math.cos(omega);
      event.a2 = -event.damping * event.damping;
      event.scale = Math.sin(omega);
      event.y1 = 0;
      event.y2 = 0;
      event.burst = Math.ceil(0.001 * sampleRate); // 1 ms of noise excitation
      // The burst's samples add up in the resonator; scale so the result peaks near 1.
      event.scale /= Math.sqrt(event.burst);
    }
    list.push(event);
  }

  /** Next sample of an event (before amplitude and pan), advancing its state. */
  render(event) {
    const t = event.time;
    const envelope = event.envelope;
    switch (event.type) {
      case "splashes": {
        // Fast 0.5 ms fade-in avoids a click at the start of the burst.
        const attack = Math.min(1, t / (0.0005 * sampleRate));
        const input = noise() * envelope * attack;
        const high = input - event.low - 0.7 * event.band;
        event.band += event.f * high;
        event.low += event.f * event.band;
        return event.band;
      }
      case "bubbles":
      case "drips": {
        // Pitch rises toward (1 + rise) × the start frequency as the bubble surfaces.
        const frequency = event.frequency * (1 + event.rise * (1 - envelope));
        event.phase += (TWO_PI * frequency) / sampleRate;
        return Math.sin(event.phase) * envelope * Math.min(1, t / 24);
      }
      case "taps": {
        const input = t < event.burst ? noise() * (1 - t / event.burst) : 0;
        const y = input + event.a1 * event.y1 + event.a2 * event.y2;
        event.y2 = event.y1;
        event.y1 = y;
        return y * event.scale;
      }
      default:
        return 0;
    }
  }

  /** Adds a list of events into the output, dropping the ones that have finished. */
  mix(list, left, right, i) {
    let l = 0;
    let r = 0;
    for (let e = list.length - 1; e >= 0; e--) {
      const event = list[e];
      const sample = this.render(event) * event.amplitude;
      l += sample * event.left;
      r += sample * event.right;
      event.envelope *= event.damping;
      if (++event.time >= event.length) {
        list[e] = list[list.length - 1];
        list.pop();
      }
    }
    left[i] += l;
    right[i] += r;
  }

  updateGust() {
    const { depth, rate } = this.o.gusts;
    if (depth <= 0) return 1;
    if (--this.gustCountdown <= 0) {
      this.gustTarget = random(-1, 1);
      this.gustCountdown = Math.ceil((sampleRate / rate) * random(0.5, 1.5));
    }
    this.gust += this.gustSmoothing * (this.gustTarget - this.gust);
    return 1 + depth * this.gust;
  }

  hissSample(side) {
    const s = this.hissState;
    const k = side * 2;
    const x = noise();
    s[k] += this.hissHighpass * (x - s[k]); // tracks the lows...
    const highpassed = x - s[k]; // ...which are then subtracted
    s[k + 1] += this.hissLowpass * (highpassed - s[k + 1]);
    return s[k + 1];
  }

  muffleSample(x, side) {
    if (!this.muffle) return x;
    const s = this.muffleState;
    const k = side * 2;
    s[k] += this.muffle * (x - s[k]);
    s[k + 1] += this.muffle * (s[k] - s[k + 1]);
    return s[k + 1];
  }

  process(_inputs, outputs) {
    if (this.stopped) {
      return false;
    }
    const output = outputs[0];
    const left = output[0];
    // Mono output (not used by the engine): render the right side into scratch space.
    this.scratch ??= new Float32Array(left.length);
    const right = output[1] ?? this.scratch;
    const { gain, hiss } = this.o;
    const countdown = this.countdown;

    for (let i = 0; i < left.length; i++) {
      for (const type of RANDOM_EVENTS) {
        if (--countdown[type] <= 0) {
          this.spawn(type);
          countdown[type] = this.nextInterval(this.o[type].rate);
        }
      }
      if (--countdown.drips <= 0) {
        this.spawn("drips", this.drips);
        countdown.drips = this.nextDripInterval();
      }

      const gust = this.updateGust();
      left[i] = hiss.level * this.hissSample(0);
      right[i] = hiss.level * this.hissSample(1);
      this.mix(this.events, left, right, i);
      left[i] = this.muffleSample(left[i] * gust, 0);
      right[i] = this.muffleSample(right[i] * gust, 1);
      this.mix(this.drips, left, right, i);

      left[i] = softLimit(left[i] * gain);
      right[i] = softLimit(right[i] * gain);
    }
    return true;
  }
}

registerProcessor("rain-processor", RainProcessor);
