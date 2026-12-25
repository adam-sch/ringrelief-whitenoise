import { Layer } from "./layer";

/** The night palette of the sprites: one letter per color. */
export const PALETTE = {
  p: "#17130f",
  q: "#251d16",
  r: "#372a1f",
  s: "#4e3b2a",
  t: "#6b5239",
  j: "#4d2c1b",
  g: "#7a4627",
  l: "#a3683a",
  h: "#7c4f35",
  i: "#a8734e",
  I: "#c08a62",
  c: "#7a4422",
  d: "#b0662f",
  e: "#d08d43",
  f: "#e2b569",
  M: "#4f4a3c",
  N: "#847b65",
  0: "#090d0b",
  4: "#26382e",
  8: "#2f4a3a",
  9: "#47684f",
  x: "#5f6156",
  y: "#97947f",
  z: "#cbc4ae",
};

/** The keeper of the valley, 13 wide, with a nightcap; without his legs. */
export const KEEPER = [
  "....8888.....",
  "..4899998....",
  ".448899998...",
  "ee.4889998...",
  "84.48888888..",
  "....hiiiiii..",
  "....hi0ii0i..",
  "...jhiiIIIi..",
  "...jgglllgg..",
  "...jgglllll..",
  "..MNjggllgN..",
  ".MNNNjgggNNN.",
  ".MNNNNNNNNNNh",
  ".MNMNNNNNN.ih",
  ".MNMNNNNNN...",
  "..hiMNNNNM...",
  "....MNNNNM...",
];

/** Three pairs of legs for the keeper: standing, then two of a step. They go right below him. */
export const KEEPER_LEGS = [
  ["....MNMMNM...", "....MNM.MN...", "....MN..ed...", "....qs..de...", "....qss.edd.."],
  ["...MNM.MNM...", "...MNM..MNM..", "...MN....ed..", "..qs.....de..", "..qss....edd."],
  ["....MNMNM....", ".....MNNM....", ".....MNed....", ".....qsde....", ".....qssedd.."],
];

/** The keeper sitting down; the bench or stone he sits on belongs below row 13. */
export const KEEPER_SITTING = [
  ".............",
  ".....8888....",
  "...4899998...",
  "..488999998..",
  ".44.48888888.",
  "ee..hiiiiii..",
  "dc..hihiihi..",
  "...jhiiIIIi..",
  "...jgglllgg..",
  "..MNjgglllg..",
  ".MNNNjgglNNN.",
  ".MNMNNNNNMNN.",
  ".MNMNNNNhi...",
  "..hiNNNNNNNM.",
  "....MMMMNNNM.",
  ".........MNed",
  ".........qsde",
  ".........qsedd",
];

/** A cat lying down, 9 wide: it fits on the keeper's cap. */
export const CAT = ["x..x.....", "xyyx.....", "0y0y....x", "yzyyyx..x", "xyyyyyxx.", ".yyyyyy.."];

/** A small lantern, 3 wide. */
export const LANTERN = [".x.", "sss", "fff", "fef", "sss"];

/**
 * A sprite as a layer; anything that isn't a letter of the palette stays see-through.
 *
 * @param {readonly string[]} rows
 * @param {{ flip?: boolean, palette?: Record<string, string> }} [options] `flip` turns it
 *   to the other side
 */
export function spriteLayer(rows, { flip = false, palette = PALETTE } = {}) {
  const width = Math.max(...rows.map((row) => row.length));
  const layer = new Layer(width, rows.length);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (color) layer.put(flip ? width - 1 - x : x, y, color);
    }
  });
  return layer;
}
