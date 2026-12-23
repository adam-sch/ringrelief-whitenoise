import { vi } from "vitest";

/**
 * Minimal Web Audio fakes for unit tests (jsdom has no Web Audio). They record
 * connections and parameter changes; they don't process audio.
 *
 * `setTargetAtTime` applies the target immediately so tests can assert on `value`.
 */

class FakeAudioParam {
  constructor(value) {
    this.value = value;
    this.setTargetAtTime = vi.fn((target) => {
      this.value = target;
    });
    this.cancelScheduledValues = vi.fn();
    this.setValueAtTime = vi.fn((target) => {
      this.value = target;
    });
  }
}

class FakeAudioNode {
  channelCount = 2;
  channelCountMode = "max";
  channelInterpretation = "speakers";

  constructor(context) {
    this.context = context;
    this.connections = new Set();
    /** Every connection with its output/input indices, for multi-channel routing. */
    this.routes = [];
  }

  connect(destination, output = 0, input = 0) {
    this.connections.add(destination);
    this.routes.push({ destination, output, input });
    return destination;
  }

  disconnect() {
    this.connections.clear();
    this.routes = [];
  }

  isConnectedTo(node) {
    return this.connections.has(node);
  }
}

class FakeGainNode extends FakeAudioNode {
  gain = new FakeAudioParam(1);
}

class FakeOscillatorNode extends FakeAudioNode {
  type = "sine";
  frequency = new FakeAudioParam(440);
  start = vi.fn();
  stop = vi.fn();
}

class FakeAudioBufferSourceNode extends FakeAudioNode {
  buffer = null;
  loop = false;
  loopEnd = 0;
  playbackRate = new FakeAudioParam(1);
  start = vi.fn();
  stop = vi.fn();
}

/** Stands in for a decoded `AudioBuffer`; only `duration` is modelled. */
export class FakeAudioBuffer {
  length = 0; // holds no samples
  /** @param {number} duration seconds */
  constructor(duration) {
    this.duration = duration;
  }
}

class FakeBiquadFilterNode extends FakeAudioNode {
  type = "lowpass";
  frequency = new FakeAudioParam(350);
  Q = new FakeAudioParam(1);
  gain = new FakeAudioParam(0);
}

class FakeDynamicsCompressorNode extends FakeAudioNode {
  threshold = new FakeAudioParam(-24);
  knee = new FakeAudioParam(30);
  ratio = new FakeAudioParam(12);
  attack = new FakeAudioParam(0.003);
  release = new FakeAudioParam(0.25);
}

class FakeChannelSplitterNode extends FakeAudioNode {
  constructor(context, numberOfOutputs) {
    super(context);
    this.numberOfOutputs = numberOfOutputs;
  }
}

class FakeChannelMergerNode extends FakeAudioNode {
  constructor(context, numberOfInputs) {
    super(context);
    this.numberOfInputs = numberOfInputs;
  }
}

export class FakeAudioWorkletNode extends FakeAudioNode {
  constructor(context, name, options) {
    super(context);
    this.name = name;
    this.options = options;
    this.port = { postMessage: vi.fn() };
    this.addEventListener = vi.fn();
    context.workletNodes.push(this);
  }
}

/**
 * Stands in for an `<audio>` element. `play()` and `pause()` fire their events
 * asynchronously, as browsers do; the `simulateExternal…()` methods act as the OS would.
 */
export class FakeMediaElement extends EventTarget {
  srcObject = null;
  paused = true;
  play = vi.fn(async () => {
    this.paused = false;
    queueMicrotask(() => this.dispatchEvent(new Event("play")));
  });
  pause = vi.fn(() => {
    this.paused = true;
    queueMicrotask(() => this.dispatchEvent(new Event("pause")));
  });

  simulateExternalPause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }

  simulateExternalPlay() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
}

/**
 * A context that can also route into a MediaStream, as real browsers can. The plain
 * FakeAudioContext leaves `createMediaStreamDestination` out, so engines built on it
 * play straight to `destination`.
 */
export function withMediaStream(context) {
  context.streamDestinations = [];
  context.createMediaStreamDestination = () => {
    const node = new FakeAudioNode(context);
    node.stream = { id: "fake-stream" };
    context.streamDestinations.push(node);
    return node;
  };
  return context;
}

/** An EventTarget, so tests can fire `statechange` with `simulateStateChange`. */
export class FakeAudioContext extends EventTarget {
  currentTime = 0;
  state = "running";
  destination = new FakeAudioNode(this);
  audioWorklet = { addModule: vi.fn(async () => {}) };

  gains = [];
  oscillators = [];
  filters = [];
  workletNodes = [];
  bufferSources = [];
  splitters = [];
  mergers = [];
  compressors = [];

  resume = vi.fn(async () => {
    this.state = "running";
  });
  suspend = vi.fn(async () => {
    this.state = "suspended";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });

  /**
   * Changes `state` the way the browser would on its own (e.g. an interruption) and
   * fires `statechange`.
   *
   * @param {AudioContextState | "interrupted"} state
   */
  simulateStateChange(state) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
  /** "Decodes" an ArrayBuffer into a 60-second buffer. Override per test for failures. */
  decodeAudioData = vi.fn(async () => new FakeAudioBuffer(60));

  createGain() {
    const node = new FakeGainNode(this);
    this.gains.push(node);
    return node;
  }

  createOscillator() {
    const node = new FakeOscillatorNode(this);
    this.oscillators.push(node);
    return node;
  }

  createChannelSplitter(numberOfOutputs = 6) {
    const node = new FakeChannelSplitterNode(this, numberOfOutputs);
    this.splitters.push(node);
    return node;
  }

  createChannelMerger(numberOfInputs = 6) {
    const node = new FakeChannelMergerNode(this, numberOfInputs);
    this.mergers.push(node);
    return node;
  }

  createDynamicsCompressor() {
    const node = new FakeDynamicsCompressorNode(this);
    this.compressors.push(node);
    return node;
  }

  createBufferSource() {
    const node = new FakeAudioBufferSourceNode(this);
    this.bufferSources.push(node);
    return node;
  }

  createBiquadFilter() {
    const node = new FakeBiquadFilterNode(this);
    this.filters.push(node);
    return node;
  }
}
