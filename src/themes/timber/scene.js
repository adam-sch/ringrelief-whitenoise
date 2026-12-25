import { Layer } from "../kit/layer";
import { backHill, frontHill, paintMoon } from "../kit/logo";
import { hash, noise } from "../kit/math";
import { glowLayer, paintPine } from "../kit/nature";

const SKY = ["#0a0f0d", "#0d1411", "#111a16", "#16211b", "#1c271f", "#262a1e", "#33291b"];
const STARS = ["#344c3e", "#5f6156", "#97947f"];
const MOON = ["#8a5226", "#a56a32", "#b67e3e", "#c08c4a"];
const FAR_HILL = ["#35443a", "#2d3b32", "#25312a", "#1c2620"];
const NEAR_HILL = ["#27342c", "#212c25", "#1b251f", "#161f1a", "#121a16"];
const PINES = ["#101813", "#131d18", "#1b2821"];
const GROUND = ["#1e2b23", "#1a261f", "#16201b", "#131c17"];
const POND = ["#17221d", "#131c18", "#101815", "#0d1412"];

/**
 * The logo's hills under its moon, a dark wood below them, and a pond at the foot.
 *
 * @type {import("../scene-types").CreateScene}
 */
export function scene(kit) {
  const moonlight = kit.bake(glowLayer(32, { light: [14, 8, 3] }));
  let layout;
  let moon;
  let valley;

  function paint({ width, height, rowsTop, foot, words }) {
    const layer = new Layer(width, height);
    const ridge = rowsTop + 4;
    for (let y = 0; y < ridge + 40; y++) {
      for (let x = 0; x < width; x++) {
        const near = Math.exp(-Math.hypot((x - moon.x) * 0.8, y - moon.y) / 34);
        layer.ramp(x, y, SKY, Math.min(1.1, y / (ridge + 10)) ** 2.6 * 4.2 + 2.2 * near);
      }
    }
    for (let i = 0; i < width * 0.3; i++) {
      const x = hash(i + 9) * width;
      const y = hash(i * 3 + 5) * ridge * 0.8;
      const hidden =
        Math.hypot(x - moon.x, y - moon.y) < moon.r + 9 ||
        words.some((w) => x > w.left - 3 && x < w.right + 3 && y < w.bottom + 3);
      if (!hidden) layer.put(x, y, STARS[Math.floor(hash(i * 7 + 1) ** 2 * 3)]);
    }
    paintMoon(layer, moon.x, moon.y, moon.r, MOON);
    for (const [hill, colors, fall] of [
      [backHill, FAR_HILL, 13],
      [frontHill, NEAR_HILL, 11],
    ]) {
      for (let x = 0; x < width; x++) {
        const top = Math.round(ridge + (hill(x / width) - 92) * 1.5);
        for (let y = top; y < height; y++) layer.ramp(x, y, colors, (y - top) / fall);
      }
    }
    const wood = foot.top - 40;
    for (let x = -4; x < width + 6; x += 5) {
      const size = 24 + hash(x + 2) * 17;
      paintPine(layer, x + hash(x + 5) * 4, wood + 13 + hash(x + 7) * 6, size, PINES, {
        seed: x + 200,
        light: x < moon.x ? 1 : -1,
      });
    }
    for (let x = 0; x < width; x++) {
      const bank = Math.round(foot.top - 1 + 2 * Math.sin(x / 23) + 1.5 * noise(x / 6, 13));
      for (let y = wood + 12 + Math.round(5 * noise(x / 30, 11)); y < bank; y++) {
        const rough = noise(x / 17 + y / 5, 21) * 0.8 + noise(x / 4 - y / 3, 22) * 0.35;
        layer.ramp(x, y, GROUND, (bank - y) / 14 + rough * 1.2);
      }
      for (let y = bank; y < height; y++) {
        layer.ramp(x, y, POND, (y - bank) / 26 + 0.5 * noise(x / 24, y >> 2));
      }
      layer.put(x, bank - 1, "#2b3e32");
    }
    return kit.bake(layer);
  }

  return {
    layout(next) {
      layout = next;
      const r = layout.shape === "side" ? 9 : 16;
      moon = { x: layout.width - r - 16, y: Math.max(r + 3, Math.round(layout.rowsTop * 0.45)), r };
      valley = paint(next);
    },
    draw(g, { rows, playing }) {
      g.drawImage(valley, 0, 0);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = playing ? 0.8 : 0.5;
      g.drawImage(moonlight, moon.x - moonlight.width / 2, moon.y - moonlight.height / 2);
      g.globalCompositeOperation = "source-over";
      if (!rows) return;
      // Behind the rows the valley steps back into the dark.
      g.globalAlpha = 0.6;
      g.fillStyle = kit.colors.background;
      g.fillRect(0, Math.round(rows.top), layout.width, Math.round(rows.bottom - rows.top));
    },
  };
}
