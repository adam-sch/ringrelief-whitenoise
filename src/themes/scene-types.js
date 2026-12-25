/*
 * What a scene gets and gives, for editors; README.md explains it. Every length is in art
 * pixels, counted from the top left of the screen.
 *
 * @typedef {{ x: number, y: number, r: number }} Disc middle and radius
 * @typedef {{ left: number, top: number, right: number, bottom: number }} Box
 * @typedef {{ top: number, bottom: number }} Span
 *
 * @typedef {object} Layout where things that stand still are; whole numbers
 * @property {number} width
 * @property {number} height
 * @property {number} px CSS pixels per art pixel, about 2 on a phone; can be a fraction
 * @property {"tall" | "wide" | "side"} shape a phone, a large screen, a phone on its side
 * @property {{ left: number, right: number }} column the width the rows take
 * @property {number} rowsTop where the first row begins
 * @property {{ top: number }} foot
 * @property {Span | null} scale null when the fine scale is in the row
 * @property {Disc} logo
 * @property {Disc} play
 * @property {Box[]} words words that never move: no stars behind them
 *
 * @typedef {object} Held what is in hand
 * @property {string} key changes when something else is taken
 * @property {boolean} on false when it was turned off
 * @property {"row" | "sheet" | "master"} place
 * @property {{ x: number, y: number }} knob
 * @property {number} seen 0 to 1: 0 when the foot, a sheet or the edge hides the knob
 * @property {{ from: number, to: number }} bar the filled part of its bar
 * @property {{ x: number, from: number, to: number, fillFrom: number, fillTo: number } | null} needle
 *   on the fine scale: the needle, the ends of the scale and of its filled part; the ends can
 *   lie far outside the screen
 * @property {number} since seconds since it was taken, 60 at most
 *
 * @typedef {object} Frame one moment; lengths can be fractions
 * @property {number} time seconds of motion so far; stands still while nothing moves
 * @property {number} step seconds since the last picture, 0.25 at most; 0 when `still`
 * @property {boolean} still this picture stays: draw everything at its goal
 * @property {boolean} playing
 * @property {boolean} resting nobody has touched the phone for a while
 * @property {boolean} dragging
 * @property {boolean} covered a sheet lies over the rows
 * @property {{ id: string, category: string, level: number, drift: number }[]} sounds those
 *   that are on; `level` 0 to 1, `drift` the gain the drift adds now, 1 for none
 * @property {Held | null} held
 * @property {Span | null} rows from the first to the last row, as far as they can be seen
 * @property {Box | null} sheet
 * @property {Span | null} master the bar of the master volume
 * @property {Box[]} quiet words that come and go: keep it dark and calm behind them
 *
 * @typedef {object} Kit
 * @property {import("./list").ThemeColors} colors of this theme
 * @property {(layer: import("./kit/layer").Layer) => CanvasImageSource} bake an image of a layer
 * @property {(width: number, height: number) => { g: CanvasRenderingContext2D, image: CanvasImageSource }} surface
 *   an empty picture to draw on, and the same as an image
 *
 * @typedef {object} Scene
 * @property {(layout: Layout) => void} layout paints what stands still
 * @property {(g: CanvasRenderingContext2D, frame: Frame) => void} draw draws one picture
 *
 * @typedef {(kit: Kit) => Scene} CreateScene
 */
export {};
