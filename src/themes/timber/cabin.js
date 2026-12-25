import { Layer } from "../kit/layer";
import { clamp } from "../kit/math";
import { spriteLayer } from "../kit/sprites";

/** How wide the house is between its corners; the roof stands out a little on each side. */
export const CABIN_WIDTH = 62;
/** From the ground to the top of the chimney. */
export const CABIN_HEIGHT = 73;
/** How far the roof stands out. */
export const EAVES = 5;
/** How far the wood shelter reaches out to the left, where there is room for one. */
export const SHELTER_WIDTH = 27;

const MIDDLE = 31;
const PEAK = 68;
const PANE = { width: 15, height: 14 };

/** The panes, from the house's left corner and the ground: two below, one under the roof. */
const WINDOWS = [
  { x: 7, y: -21 },
  { x: 41, y: -21 },
  { x: 24, y: -40 },
];

/** Where its windows are when it stands with its left corner at `x` on the ground at `y`. */
export const windowsOf = (x, y) =>
  WINDOWS.map((at) => ({
    left: x + at.x,
    top: y + at.y,
    right: x + at.x + PANE.width,
    bottom: y + at.y + PANE.height,
  }));

/** Where the smoke leaves the chimney. */
export const chimneyOf = (x, y) => ({ x: x + 49, y: y - 73 });

/** The box around it, down to its steps, with or without the shelter. */
export const houseBox = (x, y, hasShelter) => ({
  left: x - (hasShelter ? SHELTER_WIDTH : EAVES),
  top: y - CABIN_HEIGHT,
  right: x + CABIN_WIDTH + EAVES,
  bottom: y + 4,
});

/** The lantern beside the door. */
export const lanternOf = (x, y) => ({
  left: x + 39,
  top: y - 20,
  right: x + 42,
  bottom: y - 15,
});

/**
 * The gable end of a log house. A shelter for the firewood may stand at its left.
 *
 * @param {import("../kit/layer").Layer} layer
 * @param {number} x its left corner
 * @param {number} y the ground
 * @param {-1 | 1} light the side the moon is on: -1 left, 1 right
 * @param {boolean} hasShelter
 */
export function paintCabin(layer, x, y, light, hasShelter) {
  const put = (dx, dy, color) => layer.put(x + dx, y + dy, color);
  const rect = (dx, dy, width, height, color) => layer.rect(x + dx, y + dy, width, height, color);
  const roof = (dx) => -PEAK + Math.round(Math.abs(dx - MIDDLE) * 1.02);

  // The chimney, of field stones.
  rect(45, -70, 9, 30, "#252722");
  for (let course = 0; course < 10; course++) {
    for (let i = course % 2; i < 9; i += 4) {
      const stone = ["#31332d", "#2b2e28", "#383a33"][(i + course * 3) % 3];
      rect(45 + i, -70 + course * 3, Math.min(3, 9 - i), 2, stone);
    }
  }
  rect(44, -72, 11, 2, "#3e4038");

  // The wall: logs four high, lit from above, with their ends at the corners.
  for (let dx = 4; dx < CABIN_WIDTH - 4; dx++) {
    for (let dy = roof(dx) + 3; dy < 0; dy++) {
      const part = -dy % 4;
      put(dx, dy, part === 1 ? "#201913" : part === 0 ? "#4c3b29" : "#3b2e21");
    }
  }
  for (let up = 0; up < 36; up += 4) {
    for (const dx of [2, CABIN_WIDTH - 6]) {
      rect(dx, -up - 4, 4, 3, "#5a4631");
      rect(dx + 1, -up - 3, 2, 1, "#372a1f");
      rect(dx, -up - 1, 4, 1, "#251d16");
    }
  }
  rect(4, -25, CABIN_WIDTH - 8, 2, "#372a1f");

  // The roof throws its shadow on the wall.
  for (let dx = 4; dx < CABIN_WIDTH - 4; dx++) {
    for (let k = 3; k < 9; k++) {
      put(dx, roof(dx) + k, k < 7 || (dx + k) % 2 ? "#17130f" : "#251d16");
    }
  }
  for (let dx = -5; dx < CABIN_WIDTH + 5; dx++) {
    const top = roof(dx);
    const lit = dx < MIDDLE === light < 0;
    put(dx, top - 2, lit ? "#7d6849" : "#4f412f");
    put(dx, top - 1, lit ? "#5e4932" : "#4e3b2a");
    put(dx, top, "#4e3b2a");
    put(dx, top + 1, "#372a1f");
    put(dx, top + 2, "#251d16");
    if ((dx + 60) % 5 === 0) rect(dx, top - 1, 1, 2, "#372a1f");
  }
  rect(MIDDLE - 1, -PEAK - 5, 2, 5, "#5e4932");

  // The foundation, the door and its two steps.
  rect(3, -3, CABIN_WIDTH - 6, 4, "#252822");
  for (let i = 0; i < CABIN_WIDTH - 8; i += 5) rect(4 + i, -3 + (i % 2), 4, 2, "#33362f");
  rect(25, -23, 13, 23, "#17130f");
  rect(26, -22, 11, 22, "#33271c");
  for (let i = 0; i < 11; i += 3) rect(26 + i, -22, 1, 22, "#251d16");
  rect(26, -17, 11, 1, "#6b5239");
  rect(26, -6, 11, 1, "#6b5239");
  put(35, -11, "#b0662f");
  rect(22, 0, 19, 2, "#383a33");
  rect(20, 2, 23, 2, "#2b2e28");

  if (hasShelter) paintShelter(layer, x - 25, y);

  for (const { x: dx, y: dy } of WINDOWS) {
    const { width, height } = PANE;
    rect(dx - 1, dy - 1, width + 2, height + 3, "#4e3b2a");
    rect(dx, dy, width, height, "#121814");
    rect(dx + 7, dy, 1, height, "#4e3b2a");
    rect(dx, dy + 6, width, 1, "#4e3b2a");
    rect(dx - 1, dy + height, width + 2, 2, "#5a4631");
    rect(dx + 2, dy + 2, 3, 1, "#212c26");
  }
}

function paintShelter(layer, x, y) {
  layer.rect(x + 2, y - 20, 25, 20, "#17130f");
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 6; i++) {
      const left = x + 5 + i * 4 - (row % 2) * 2;
      if (left <= x + 2) continue;
      const top = y - 4 - row * 4;
      layer.rect(left, top, 3, 3, ["#443425", "#3d2f1d", "#372a1f"][(i + row * 2) % 3]);
      layer.put(left + 1, top + 1, "#5a4631");
    }
  }
  for (let i = -2; i < SHELTER_WIDTH; i++) {
    const top = y - 22 - Math.round((i + 2) * 0.32);
    layer.put(x + i, top - 2, "#6d5b41");
    layer.rect(x + i, top - 1, 1, 2, (i + 2) % 5 ? "#4e3b2a" : "#372a1f");
    layer.put(x + i, top + 1, "#251d16");
  }
  layer.rect(x + 1, y - 21, 2, 21, "#5a4631");
}

/** A lit window, to be laid over a dark one. */
export function windowLayer() {
  const layer = new Layer(PANE.width, PANE.height);
  for (let y = 0; y < PANE.height; y++) {
    for (let x = 0; x < PANE.width; x++) {
      const isFrame = x === 7 || y === 6;
      // Warmest near the lamp in the middle of the room.
      const far = Math.hypot((x - 7) / 9, (y - 5) / 9);
      const step = clamp(Math.round(far * 2 + ((x + y) % 2) * 0.3), 0, 2);
      layer.put(x, y, isFrame ? "#4e3b2a" : ["#7d4c24", "#6f4320", "#5b361b"][step]);
    }
  }
  return layer;
}

/** The lantern beside the door. */
export const lanternLayer = () => spriteLayer([".t.", "sss", "ded", "ded", "sss"]);
