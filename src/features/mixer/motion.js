import { clamp } from "@/lib/audio/params";

/** Whether things should jump to where they are going: asked for, or nobody can see it. */
export const prefersStill = () =>
  document.hidden || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true);

/** Slow at both ends; `--ease-glide` in globals.css is the same curve. @param {number} t 0–1 */
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/**
 * @param {number} ms
 * @param {(progress: number) => void} onFrame eased, 0–1; always ends with 1
 * @param {() => void} [onEnd]
 * @returns {() => void} stops it where it is
 */
export function animate(ms, onFrame, onEnd = () => {}) {
  if (prefersStill()) {
    onFrame(1);
    onEnd();
    return () => {};
  }
  const start = performance.now();
  let request = requestAnimationFrame(function frame(now) {
    const t = clamp((now - start) / ms, 0, 1);
    onFrame(ease(t));
    if (t < 1) request = requestAnimationFrame(frame);
    else onEnd();
  });
  return () => cancelAnimationFrame(request);
}
