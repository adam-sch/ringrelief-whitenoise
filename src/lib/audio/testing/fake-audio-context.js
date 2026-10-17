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
  }
}

class FakeAudioNode {
  constructor(context) {
    this.context = context;
    this.connections = new Set();
  }

  connect(destination) {
    this.connections.add(destination);
    return destination;
  }

  disconnect() {
    this.connections.clear();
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

class FakeBiquadFilterNode extends FakeAudioNode {
  type = "lowpass";
  frequency = new FakeAudioParam(350);
  Q = new FakeAudioParam(1);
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

export class FakeAudioContext {
  currentTime = 0;
  state = "running";
  destination = new FakeAudioNode(this);
  audioWorklet = { addModule: vi.fn(async () => {}) };

  gains = [];
  oscillators = [];
  filters = [];
  workletNodes = [];

  resume = vi.fn(async () => {
    this.state = "running";
  });
  suspend = vi.fn(async () => {
    this.state = "suspended";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });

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

  createBiquadFilter() {
    const node = new FakeBiquadFilterNode(this);
    this.filters.push(node);
    return node;
  }
}
