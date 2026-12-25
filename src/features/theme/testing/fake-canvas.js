import { vi } from "vitest";

/** jsdom draws nothing. This stand-in for a 2D context notes what is asked of it, and is strict. */

const NUMBERS_ONLY = [
  "fillRect",
  "clearRect",
  "strokeRect",
  "rect",
  "arc",
  "ellipse",
  "moveTo",
  "lineTo",
  "bezierCurveTo",
  "quadraticCurveTo",
  "translate",
  "scale",
  "rotate",
  "setTransform",
  "transform",
];
const OTHER = ["save", "restore", "reset", "beginPath", "closePath", "fill", "stroke", "clip"];

/** A color that isn't one is ignored by a real canvas, without a word. */
const COLOR = /^(#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|(rgb|hsl)a?\([\d.%,/\s]+\)|transparent)$/i;

function checkNumbers(name, values) {
  if (!values.every(Number.isFinite)) throw new TypeError(`${name}(${values.join(", ")})`);
}

/** @param {HTMLCanvasElement} canvas */
export function createFakeContext(canvas) {
  const gradient = () => ({
    addColorStop(at, color) {
      checkNumbers("addColorStop", [at]);
      if (!COLOR.test(color)) throw new TypeError(`Not a color: ${color}`);
    },
  });
  let depth = 0;
  const g = {
    canvas,
    calls: /** @type {[string, ...unknown[]][]} */ ([]),
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    /** 0 when every save has its restore. */
    get depth() {
      return depth;
    },
    drawImage(image, ...numbers) {
      if (!(image instanceof HTMLCanvasElement)) throw new TypeError("drawImage without an image");
      checkNumbers("drawImage", numbers);
      g.calls.push(["drawImage", image, ...numbers, g.globalAlpha]);
    },
    createImageData(width, height) {
      checkNumbers("createImageData", [width, height]);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    putImageData(data, ...numbers) {
      checkNumbers("putImageData", numbers);
      g.calls.push(["putImageData", data, ...numbers]);
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    createPattern: () => ({}),
  };
  for (const name of NUMBERS_ONLY) {
    g[name] = (...numbers) => {
      checkNumbers(name, numbers.map(Number));
      g.calls.push([name, ...numbers]);
    };
  }
  for (const name of OTHER) {
    g[name] = () => {
      if (name === "save") depth++;
      if (name === "restore") depth--;
      if (name === "reset") {
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }
      g.calls.push([name]);
    };
  }
  for (const name of ["fillStyle", "strokeStyle"]) {
    let value = "#000000";
    Object.defineProperty(g, name, {
      get: () => value,
      set(next) {
        if (typeof next === "string" && !COLOR.test(next)) {
          throw new TypeError(`Not a color: ${next}`);
        }
        value = next;
      },
    });
  }
  return g;
}

/**
 * Gives every canvas such a context until the mocks are restored.
 *
 * @returns {(canvas: HTMLCanvasElement) => ReturnType<typeof createFakeContext>}
 */
export function installFakeCanvas() {
  const contexts = new WeakMap();
  const contextOf = (canvas) => {
    if (!contexts.has(canvas)) contexts.set(canvas, createFakeContext(canvas));
    return contexts.get(canvas);
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function getContext() {
    return contextOf(this);
  });
  return contextOf;
}
