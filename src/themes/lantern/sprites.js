import { PALETTE } from "../kit/sprites";

/**
 * The colors of the figures here. In warm light wool that was cream looks like skin, so this
 * keeper wears a slate-blue coat, a red scarf, dark trousers and boots.
 */
export const CLOTHES = {
  ...PALETTE,
  A: "#1c2930",
  B: "#2b3d46",
  C: "#3b525b",
  S: "#7a3a2a",
  R: "#54281e",
  T: "#4e3b2a",
  E: "#a3743a",
  u: "#1f1a16",
  v: "#2f271f",
  P: "#120f0c",
  Q: "#3a2a1c",
  m: "#5c4a35",
  e: "#a8703a",
  d: "#8a5228",
  h: "#6b4c38",
  i: "#87684f",
  I: "#97775b",
  j: "#33221a",
  g: "#452e22",
  l: "#5a3e2d",
};

/** The keeper with his coat on, 13 wide; without his legs. */
export const KEEPER = [
  "....8888.....",
  "..4899998....",
  ".448899998...",
  "ee.4889998...",
  "ed.48888888..",
  "....hiiiiii..",
  "....hi0ii0i..",
  "...jhiiIIIi..",
  "...jgglllgg..",
  "...jgglllll..",
  "..ABjggllgR..",
  ".ABBRSgggSBC.",
  ".ABBBRSSSBBCm",
  ".ABABBBSRB.mm",
  ".ABABBBSRC...",
  "..mmTTTETT...",
  "....ABBABC...",
];

/** Standing, then two of a step: the skirt of the coat, trousers, boots. They go below him. */
export const LEGS = [
  ["....ABBABC...", "....uv.uv....", "....uv.uv....", "....PQ.PQ....", "....PQQ.PQQ.."],
  ["...ABBBABBC..", "...uv...uv...", "...uv....uv..", "..PQ.....PQ..", "..PQQ....PQQ."],
  ["....ABBABC...", ".....uvv.....", ".....uvuv....", ".....PQuv....", ".....PQQPQ..."],
];

/** The keeper on his bench, whose seat belongs below row 14. */
export const SITTING = [
  ".............",
  ".....8888....",
  "...4899998...",
  "..488999998..",
  ".44.48888888.",
  "ee..hiiiiii..",
  "ed..hihiihi..",
  "...jhiiIIIi..",
  "...jgglllgg..",
  "..ABjgglllg..",
  ".ABBRSggSSBC.",
  ".ABABRSSSBBC.",
  ".ABABBBSRmm..",
  "..mmTTTETTvv.",
  "....ABBBuuuv.",
  ".........uuv.",
  ".........PQ..",
  ".........PQQ.",
];
