import { clamp } from "@/lib/audio/params";

const MAX_PIXEL_RATIO = 3;
/** How tall the marks are by their size, px, and how strong. */
const MARK_PX = [8, 13, 19];
const MARK_INK = [0.42, 0.64, 0.95];
/** Past the volume limit the scale goes on, but faintly: it can't be reached. */
const BEYOND_LIMIT = 0.35;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {number} width css px
 * @param {number} height css px
 * @returns {CanvasRenderingContext2D | null} cleared; null where canvas isn't supported
 */
export function prepareCanvas(canvas, width, height) {
  const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext("2d");
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  context?.clearRect(0, 0, width, height);
  return context;
}

/**
 * The fine scale: a piece of the bar, magnified. It is filled up to the value like the bar,
 * with marks along its edge and their names below. Everything is measured from the needle,
 * which stands at the value.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {object} look
 * @param {import("./scales").Scale} look.scale
 * @param {number} look.value at the needle
 * @param {number} look.max how far it can be set
 * @param {number} look.needle px from the left
 * @param {number} look.px between two units
 * @param {number} look.zoom 0 shows the marks of the whole range, 1 those of the fine scale
 * @param {number} look.width px
 * @param {number} look.height px
 * @param {number} look.band how much of the height, from the top, is the bar itself
 * @param {boolean} look.rising the bar it belongs to lies below: marks at the bottom
 * @param {string} look.font
 * @param {{ ink: string, ground: string, fill: string, held: string }} look.colors
 * @param {number} look.even how strong the filled part is, 0–1
 * @param {number} look.glow a pool of the held color around the needle, 0–1
 */
export function drawScale(context, look) {
  const { scale, value, max, needle, px, zoom, width, height, band, rising, colors } = look;
  const xOf = (at) => needle + (at - value) * px;
  const from = clamp(xOf(scale.min), 0, width);
  const to = clamp(xOf(scale.max), 0, width);
  const origin = scale.rest === undefined ? from : clamp(xOf(scale.rest), 0, width);
  const tip = clamp(needle, 0, width);

  context.globalAlpha = 1;
  context.fillStyle = colors.ground;
  context.fillRect(from, 0, to - from, band);
  context.globalAlpha = look.even;
  context.fillStyle = colors.fill;
  context.fillRect(Math.min(origin, tip), 0, Math.abs(tip - origin), band);
  if (look.glow > 0) {
    const reach = Math.min(width * 0.46, 260);
    const pool = context.createLinearGradient(tip - reach, 0, tip + reach, 0);
    pool.addColorStop(0, "transparent");
    pool.addColorStop(0.5, colors.held);
    pool.addColorStop(1, "transparent");
    context.globalAlpha = look.glow;
    context.fillStyle = pool;
    context.fillRect(from, 0, to - from, band);
  }

  context.textAlign = "center";
  context.font = look.font;
  context.fillStyle = colors.ink;
  const lift = rising ? 21 : height - 12;

  /** @param {import("./scales").Tick[]} ticks @param {number} strength 0–1 */
  function lay(ticks, strength) {
    if (strength <= 0) return;
    const names = ticks.filter(({ label }) => label).map(({ at }) => xOf(at));
    const gaps = names.slice(1).map((x, i) => Math.abs(x - names[i]));
    const gap = Math.min(Infinity, ...gaps);
    for (const { at, size, label } of ticks) {
      const x = xOf(at);
      if (x < -60 || x > width + 60) continue;
      const ink = strength * (at > max + 1e-6 ? BEYOND_LIMIT : 1);
      const tall = MARK_PX[size];
      context.globalAlpha = ink * MARK_INK[size];
      context.fillRect(x - 0.75, rising ? height - tall : 0, 1.5, tall);
      if (!label) continue;
      // The two ends of the range keep their names whole; any other fades as it leaves.
      const wide = context.measureText(label).width;
      const isEnd = at <= scale.min || at >= scale.max;
      const half = wide / 2 + 6;
      const near = isEnd && x > -8 && x < width + 8;
      const middle = near ? clamp(x, half, width - half) : x;
      const room = clamp((gap - Math.abs(middle - x) - wide - 2) / 8, 0, 1);
      const inside = clamp((Math.min(middle, width - middle) - wide / 2) / 8 + 0.5, 0, 1);
      context.globalAlpha = ink * room * inside;
      context.fillText(label, middle, lift);
    }
  }
  lay(scale.whole, clamp(1 - zoom * 3.2, 0, 1));
  const left = value - (needle + 60) / px;
  const right = value + (width - needle + 60) / px;
  lay(scale.ticks(left, right, { at: value, px }), clamp(zoom * 2.6 - 1.3, 0, 1));
  context.globalAlpha = 1;
}
