import { Layer } from "../kit/layer";
import { backHill, frontHill } from "../kit/logo";
import { approach, clamp, hash, noise } from "../kit/math";
import { glowLayer, paintPine } from "../kit/nature";

const SKY = ["#0c1210", "#0e1512", "#111915", "#151f1a", "#1a251e", "#23271d", "#2f281b"];
const STARS = ["#2f3d34", "#4b5347", "#7d7b68"];
const FAR_HILL = ["#2a372e", "#243028", "#1f2a23", "#1c2620"];
const NEAR_HILL = ["#222e27", "#1e2922", "#1a241e", "#18211c"];
const PINES = ["#111a15", "#141f19", "#1c2922"];
const MEADOW = ["#202e25", "#1c2921", "#18231d", "#141d18", "#0f1714", "#0d1411"];

/**
 * Night over the logo's two hills. The knob in hand is a lantern that lights the fine scale.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  const flame = kit.bake(glowLayer(22));
  const pool = kit.bake(glowLayer(48, { flat: 0.5, light: [14, 9, 4] }));
  let layout;
  let valley;
  /** What follows slowly: the strength of the light, and where it falls. */
  let light = { strength: 0, foot: null };

  function paint({ width, height, rowsTop, foot, words }) {
    const layer = new Layer(width, height);
    const tall = clamp(Math.round((foot.top - rowsTop) * 0.45), 44, 92);
    const ridge = foot.top - tall;
    for (let y = 0; y < foot.top; y++) {
      for (let x = 0; x < width; x++) {
        const down = Math.min(1.1, y / (ridge + 16));
        const middle = 1 - Math.abs(x / width - 0.46) / 0.62;
        layer.ramp(x, y, SKY, down ** 4 * (3.2 + 2.2 * middle) + 0.3);
      }
    }
    for (let i = 0; i < width * 0.3; i++) {
      const x = hash(i + 9) * width;
      const y = hash(i * 3 + 5) ** 1.3 * ridge * 0.9;
      const hidden = words.some((w) => x > w.left - 3 && x < w.right + 3 && y < w.bottom + 3);
      if (!hidden) layer.put(x, y, STARS[Math.floor(hash(i * 7 + 1) ** 2 * 3)]);
    }
    const grow = Math.min(width / 120, tall / 46);
    for (const [hill, colors] of [
      [backHill, FAR_HILL],
      [frontHill, NEAR_HILL],
    ]) {
      for (let x = 0; x < width; x++) {
        const top = Math.round(ridge + (hill(x / width) - 80) * grow);
        for (let y = top; y < height; y++) layer.ramp(x, y, colors, (y - top) / 10);
      }
    }
    const wood = ridge + Math.round(tall * 0.62);
    for (let x = -4; x < width + 6; x += 6) {
      const size = 9 + hash(x + 2) * 12;
      paintPine(layer, x + hash(x + 5) * 4, wood + 5 + hash(x + 7) * 4, size, PINES, {
        seed: x + 200,
        light: x < width / 2 ? 1 : -1,
      });
    }
    for (let x = 0; x < width; x++) {
      for (let y = wood + Math.round(4 * noise(x / 30, 11)); y < height; y++) {
        const rough = noise(x / 17 + y / 5, 21) * 0.8 + noise(x / 4 - y / 3, 22) * 0.35;
        layer.ramp(x, y, MEADOW, Math.max(0, y - foot.top) / 16 + rough);
      }
    }
    return kit.bake(layer);
  }

  return {
    layout(next) {
      layout = next;
      valley = paint(next);
      light.foot = null;
    },
    draw(g, { held, playing, resting, still, step }) {
      g.drawImage(valley, 0, 0);
      const goal = held?.on ? held.seen * (playing && !resting ? 1 : 0.5) : 0;
      light.strength = still ? goal : approach(light.strength, goal, step, 0.2);
      if (!held || light.strength < 0.01) return;

      const footX = held.needle?.x ?? held.knob.x;
      light.foot = still || light.foot === null ? footX : approach(light.foot, footX, step, 0.15);
      const footY = layout.scale.top;
      g.globalCompositeOperation = "lighter";
      const glow = (image, x, y, alpha) => {
        g.globalAlpha = alpha * light.strength;
        g.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height / 2));
      };
      glow(flame, held.knob.x, held.knob.y, 0.9);
      glow(pool, light.foot, footY, 0.8);
      glow(pool, (held.knob.x + light.foot) / 2, (held.knob.y + footY) / 2, 0.35);
    },
  };
}
