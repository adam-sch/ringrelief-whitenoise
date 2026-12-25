import { makeLayout } from "./measure";
import { createKit } from "./scene-driver";

/** Size of a sample in the picker, in art pixels; it is shown one to one in CSS pixels. */
export const SAMPLE = { width: 132, height: 84 };

/** The scene is laid out on a small phone, and the sample is the part around the foot's top. */
const PHONE = { width: SAMPLE.width, height: 300, px: 2, shape: /** @type {const} */ ("tall") };
const ABOVE_FOOT = 58;

/**
 * Draws one still picture of a theme, with its light at work.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {import("@/themes").Theme} theme
 */
export function drawSample(canvas, theme) {
  canvas.width = SAMPLE.width;
  canvas.height = SAMPLE.height;
  const target = canvas.getContext("2d");
  if (!target) return;
  try {
    const kit = createKit(theme.colors);
    const layout = makeLayout(PHONE, theme.scale);
    const scene = theme.scene(kit);
    const { g, image } = kit.surface(layout.width, layout.height);
    const footTop = layout.foot.top;
    const x = Math.round(layout.width * 0.6);
    scene.layout(layout);
    scene.draw(g, {
      time: 0,
      step: 0,
      still: true,
      playing: true,
      resting: false,
      dragging: false,
      covered: false,
      sounds: [],
      held: {
        key: "sample",
        on: true,
        place: "row",
        knob: { x, y: footTop - ABOVE_FOOT + 6 },
        seen: 1,
        bar: { from: 0, to: x },
        needle: {
          x: theme.scale === "middle" ? layout.width / 2 : x,
          from: 0,
          to: layout.width,
          fillFrom: 0,
          fillTo: x,
        },
        since: 60,
      },
      rows: null,
      sheet: null,
      master: null,
      quiet: [],
    });
    target.drawImage(image, 0, ABOVE_FOOT - footTop);
  } catch (error) {
    console.error(`The sample of the theme "${theme.id}" failed`, error);
  }
}
