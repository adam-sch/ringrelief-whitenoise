import { Layer } from "../kit/layer";

const EMPTY = 0;

/** Sides on which something stands free in front of what lies farther back. */
export const LEFT = 1;
export const RIGHT = 2;
export const TOP = 4;

/**
 * A layer that knows more than colors: how much light every pixel gives back (`gives`, 0 to
 * 255), and where edges are that a light can catch (`edges`). Things are painted from back to
 * front, each after `thing()`.
 */
export class Matter extends Layer {
  constructor(width, height) {
    super(width, height);
    const size = this.width * this.height;
    this.gives = new Uint8Array(size);
    this.edges = new Uint8Array(size);
    this.things = new Uint16Array(size);
    this.current = 0;
    this.gift = 0;
  }

  /** What is painted from now on is a new thing, in front of everything before. */
  thing(gift) {
    this.current++;
    this.gift = gift;
  }

  put(x, y, color) {
    super.put(x, y, color);
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = y * this.width + x;
    this.gives[i] = this.gift;
    this.things[i] = this.current;
  }

  /** Finds the edges, once all is painted. Air and water (`gives` under 30) have none. */
  findEdges() {
    const { width, height, things } = this;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        if (this.gives[i] < 30) continue;
        const own = things[i];
        this.edges[i] =
          (x > 0 && things[i - 1] < own ? LEFT : 0) |
          (x < width - 1 && things[i + 1] < own ? RIGHT : 0) |
          (y > 0 && things[i - width] < own ? TOP : 0);
      }
    }
  }
}

/**
 * The picture before the light falls on it: what stands still, and on it what moves. Things
 * that move are stamped anew for every picture; only the lines they touched are made good.
 */
export class Stage {
  /** @param {Matter} matter */
  constructor(matter) {
    this.matter = matter;
    this.width = matter.width;
    this.height = matter.height;
    this.pixels = matter.pixels.slice();
    this.gives = matter.gives.slice();
    this.edges = matter.edges.slice();
    /** Lines with something on them now. */
    this.used = new Uint8Array(this.height);
  }

  /** Takes away all that moves. `changed` gets a mark for every line that had something. */
  clear(changed) {
    const { matter, width, used } = this;
    for (let y = 0; y < this.height; y++) {
      if (!used[y]) continue;
      const from = y * width;
      const to = from + width;
      this.pixels.set(matter.pixels.subarray(from, to), from);
      this.gives.set(matter.gives.subarray(from, to), from);
      this.edges.set(matter.edges.subarray(from, to), from);
      changed[y] = 1;
    }
    used.fill(0);
  }

  /**
   * @param {Layer} layer
   * @param {number} x its left
   * @param {number} y its top
   * @param {number} gift how much light it gives back; 0 for what shines itself
   * @param {(x: number, y: number) => boolean} [shows] leaves out pixels, for one thing
   *   turning into another
   */
  stamp(layer, x, y, gift, shows) {
    x = Math.round(x);
    y = Math.round(y);
    const has = (i, j) =>
      i >= 0 && j >= 0 && i < layer.width && j < layer.height
        ? layer.pixels[j * layer.width + i] !== EMPTY
        : false;
    for (let j = 0; j < layer.height; j++) {
      const line = y + j;
      if (line < 0 || line >= this.height) continue;
      this.used[line] = 1;
      for (let i = 0; i < layer.width; i++) {
        const at = x + i;
        if (at < 0 || at >= this.width || !has(i, j) || (shows && !shows(at, line))) continue;
        const k = line * this.width + at;
        this.pixels[k] = layer.pixels[j * layer.width + i];
        this.gives[k] = gift;
        this.edges[k] = gift
          ? (has(i - 1, j) ? 0 : LEFT) | (has(i + 1, j) ? 0 : RIGHT) | (has(i, j - 1) ? 0 : TOP)
          : 0;
      }
    }
  }
}
