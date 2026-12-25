import { Layer } from "../kit/layer";

/**
 * The sawn end of a log.
 *
 * @param {number} r its radius
 * @param {boolean} lit
 */
export function logEndLayer(r, lit) {
  const wood = lit ? ["#2b2419", "#3a3222", "#473e2a"] : ["#17170f", "#1e1d15", "#24221a"];
  const bark = lit ? ["#74674a", "#574c36", "#2b2419"] : ["#3a3627", "#2c291e", "#17170f"];
  const layer = new Layer(r * 2 + 1, r * 2 + 1);
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const out = Math.hypot(x, y);
      if (out > r + 0.3) continue;
      if (out > r - 1.2) layer.ramp(x + r, y + r, bark, 0.9 + (1.3 * y) / r);
      else if (out > r - 3) layer.put(x + r, y + r, wood[0]);
      else {
        const ring = [0.34, 0.64].some((at) => Math.abs(out - r * at) < 0.55) ? 0.8 : 0;
        layer.ramp(x + r, y + r, wood, 1.7 - (y / r) * 0.5 - ring, 0.3);
      }
    }
  }
  return layer;
}

/** For the picker, which has no controls: a timber lit up to `x`, with its peg. */
export function sampleLayer(width, x) {
  const layer = new Layer(width, 10);
  layer.rect(0, 1, width, 8, "#1b1e18");
  layer.rect(0, 1, width, 1, "#2c2f26");
  layer.rect(0, 1, x, 8, "#49422f");
  layer.rect(0, 1, x, 1, "#7a7050");
  layer.rect(0, 8, x, 1, "#302c21");
  layer.rect(x - 2, 0, 5, 10, "#cf994e");
  return layer;
}
