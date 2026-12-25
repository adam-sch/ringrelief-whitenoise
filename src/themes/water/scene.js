import { Layer } from "../kit/layer";
import { backHill, frontHill, paintMoon } from "../kit/logo";
import { approach, clamp, hash, noise } from "../kit/math";
import { glowLayer, paintPine } from "../kit/nature";

const SKY = ["#0a0f0d", "#0d1411", "#111a16", "#16211b", "#1c271f", "#262a1e", "#35291b"];
const STARS = ["#344c3e", "#5f6156", "#97947f"];
const MOON = ["#7c4a22", "#9a642e", "#b67f3c", "#c48f49"];
const FAR_HILL = ["#33443a", "#2c3b32", "#25322b", "#1f2a24", "#1b2520"];
const NEAR_HILL = ["#212f26", "#1c2820", "#17221c", "#131c17"];
const PINES = ["#0f1713", "#131d18", "#1c2a22"];
const POND = ["#18241e", "#131d19", "#101815", "#0d1412", "#0b110f"];
const LIGHT = ["#4a2c18", "#7a4422", "#b0662f"];

/**
 * The logo's moon and hills over a pond. The knob's light lies on the water, down to the needle.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  const flame = kit.bake(glowLayer(19));
  const shine = kit.bake(glowLayer(26, { flat: 0.62 }));
  let layout;
  let valley;
  let strength = 0;

  function paint({ width, height, foot, words }) {
    const layer = new Layer(width, height);
    const shore = foot.top + 6;
    const tall = clamp(foot.top / 200, 0.5, 1.6);
    const moon = { x: Math.round(width * 0.6), y: Math.round(shore - 38 - 18 * tall), r: 13 };
    for (let y = 0; y < shore; y++) {
      for (let x = 0; x < width; x++) {
        const near = Math.exp(-Math.hypot((x - moon.x) * 0.8, y - moon.y) / (moon.r * 1.9));
        layer.ramp(x, y, SKY, Math.min(1.1, y / (shore - 30)) ** 3 * 3.8 + 1.3 * near);
      }
    }
    for (let i = 0; i < width * 0.35; i++) {
      const x = hash(i + 9) * width;
      const y = hash(i * 3 + 5) ** 1.3 * (shore - 56);
      const hidden =
        Math.hypot(x - moon.x, y - moon.y) < moon.r + 10 ||
        words.some((w) => x > w.left - 3 && x < w.right + 3 && y < w.bottom + 3);
      if (!hidden) layer.put(x, y, STARS[Math.floor(hash(i * 7 + 1) ** 2 * 3)]);
    }
    paintMoon(layer, moon.x, moon.y, moon.r, MOON);
    const back = (x) => Math.round(shore - 18 - (103 - backHill(x / width)) * tall);
    const front = (x) => Math.round(shore - 15 - (103 - frontHill(x / width)) * 1.3);
    for (let x = 0; x < width; x++) {
      for (let y = back(x); y < shore; y++) layer.ramp(x, y, FAR_HILL, (y - back(x)) / 8);
    }
    for (let x = -4; x < width + 6; x += 5) {
      const size = 12 + hash(x + 2) * 12;
      paintPine(layer, x + hash(x + 5) * 4, front(x) + 5 + hash(x + 7) * 3, size, PINES, {
        seed: x + 200,
        light: x < moon.x ? 1 : -1,
      });
    }
    for (let x = 0; x < width; x++) {
      for (let y = front(x); y < shore; y++) {
        const rough = noise(x / 17 + y / 5, 21) + noise(x / 4 - y / 3, 22) * 0.4;
        layer.ramp(x, y, NEAR_HILL, (y - front(x)) / 14 + rough);
      }
      const bank = Math.round(shore - 2 + 1.6 * Math.sin(x / 23) + 1.6 * noise(x / 6, 13));
      for (let y = bank; y < height; y++) {
        layer.ramp(x, y, POND, (y - bank) / 38 + 0.5 * noise(x / 24, y >> 2));
      }
      layer.put(x, bank - 1, "#2f4436");
    }
    return kit.bake(layer);
  }

  /** The knob's light on the water, broken into short dashes that sway a little. */
  function drawReflection(g, x, top, bottom, time) {
    g.globalAlpha = strength;
    for (let y = top; y < bottom; y++) {
      const down = (y - top) / (bottom - top);
      const sway = Math.sin(y * 0.9 + time) * (0.5 + 0.9 * down);
      LIGHT.forEach((color, i) => {
        const half = Math.round((2 + 3.6 * down + 1.7 * Math.sin(y * 1.7 + time)) * (1 - i * 0.35));
        if (half < 1 || hash(y * 3.3 + i) < 0.2 * (i + 1)) return;
        g.fillStyle = color;
        g.fillRect(Math.round(x + sway) - half, y, half * 2 + 1, 1);
      });
    }
  }

  return {
    layout(next) {
      layout = next;
      valley = paint(next);
    },
    draw(g, { held, playing, resting, still, step, time }) {
      g.drawImage(valley, 0, 0);
      const goal = held?.on ? held.seen * (playing && !resting ? 1 : 0.55) : 0;
      strength = still ? goal : approach(strength, goal, step, 0.2);
      if (!held || strength < 0.01) return;

      const x = held.needle?.x ?? held.knob.x;
      const top = layout.foot.top + 8;
      const glow = (image, y, alpha, at) => {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = alpha * strength;
        g.drawImage(image, Math.round(at - image.width / 2), Math.round(y - image.height / 2));
        g.globalCompositeOperation = "source-over";
      };
      glow(flame, held.knob.y, 0.8, held.knob.x);
      glow(shine, (top + layout.scale.top) / 2, 0.75, x);
      drawReflection(g, x, top, layout.scale.top, time * 0.9);
    },
  };
}
