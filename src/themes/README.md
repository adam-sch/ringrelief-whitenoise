# Themes

A theme is a picture behind the mixer, a set of colors, and a place for the fine scale. The
controls are the same in every theme. Why it is built this way: `docs/decisions/0009-themes.md`.

## Files

| File                    | What is in it                                                                  |
| ----------------------- | ------------------------------------------------------------------------------ |
| `<id>/theme.js`         | id, name, line, `scale`, `colors`                                              |
| `<id>/scene.js`         | `export function scene(kit)`: draws the picture. More files beside it are fine |
| `<id>/<id>.css`         | sizes and shapes, every rule below `[data-theme="<id>"]`, no color             |
| `list.js`, `styles.css` | every theme, without its scene                                                 |
| `index.js`              | adds the scenes                                                                |
| `kit/`                  | shared tools for pixel art                                                     |
| `scene-types.js`        | the types of everything below, for the editor                                  |

## Add a theme

1. Make the folder with the three files. `scale` is where the needle of the fine scale stands:
   `"middle"` of the foot, `"under"` the knob, or in the `"row"` of the bar itself.
2. Give every color token a value; the test names the missing ones. Colors are `#rrggbb`; `row`
   and `sheet` may let the picture through (`#rrggbbaa`).
3. Add it to `list.js`, `styles.css`, and `SCENES` in `index.js`. The id is stored on people's
   phones: never rename it.
4. `pnpm test src/themes` checks the contract: colors, contrast, brightness, CSS, and the scene
   with all kinds of input.

Tokens: `background` the page, `sky` its top and the browser bar, `card` raised surfaces,
`sheet`, `row` the backing of a row, `line` thin lines, `rail` tick marks, `trough` the empty
part of a bar, `bar` its filled part without a dye, `dyes` that part for each kind of sound,
`knob` at rest, `held` what is in hand, `foreground` words, `ivory` the one thing that matters
most, `muted` second-level words, `danger`, `accent` focus rings, `fill` borders and filled
controls, `star`, `ember`, `chip-on` and `chip-on-ink` a chosen button, `play` and `play-ink`,
`logo-light` how bright the icon is, 0 to 1.

## What a scene is

```js
export function scene(kit) {
  let valley;
  return {
    layout(layout) {
      const layer = new Layer(layout.width, layout.height);
      // paint everything that stands still
      valley = kit.bake(layer);
    },
    draw(g, frame) {
      g.drawImage(valley, 0, 0);
      // draw what moves
    },
  };
}
```

`scene` runs again when the theme is chosen or the canvas was lost. `layout` runs before the
first `draw`, and again when something that stands still has moved: a resize, a turned phone.
`draw` runs for every picture. `g` is a 2D context, empty and with everything at its default.
Leave as many `restore` as `save` behind. A later `layout` must also work with what the scene
already remembers.

**A scene only draws.** It imports only from `src/themes` and uses no global of the browser: no
elements, timers, storage, sound, `Date` or `Math.random`. Lint sees to it. An error is caught:
the picture goes and the plain page color stays until another theme is chosen, or one of 3 more
tries goes well (after a new size, or when the app is opened again).

**Lengths are in art pixels**, from the top left of the screen. One is 2 CSS pixels on a phone
and 3 on a large screen, or near that, so that it is a whole number of real pixels. A phone of
412 x 915 is about 206 x 458. In `layout` they are whole numbers, in `frame` they can be
fractions: round before drawing.

### kit

| Field                    | What it is                                                                  |
| ------------------------ | --------------------------------------------------------------------------- |
| `colors`                 | the theme's own, as in `theme.js` (`kit.colors.dyes.rain`)                  |
| `bake(layer)`            | turns a `Layer` into an image for `drawImage`, with `width` and `height`    |
| `surface(width, height)` | `{ g, image }`: an empty picture to draw on with a context, and as an image |

Bake things once, in `scene` or `layout`, or keep them in a `Map`; never in every `draw`.

### layout

Every field is always there; what isn't on the screen yet has a likely place.

| Field             | Unit          | What it is                                                        |
| ----------------- | ------------- | ----------------------------------------------------------------- |
| `width`, `height` | art px        | the whole screen                                                  |
| `px`              | CSS px        | the size of an art pixel                                          |
| `shape`           |               | `"tall"` a phone, `"side"` a phone on its side, `"wide"` a screen |
| `column`          | `left, right` | the width the rows take; the whole width on a phone               |
| `rowsTop`         | y             | where the first row begins, unscrolled                            |
| `foot.top`        | y             | top of the foot: name, number, scale, master volume, keys         |
| `scale`           | `top, bottom` | the fine scale in the foot; `null` if the theme has it in the row |
| `logo`, `play`    | `x, y, r`     | middle and radius                                                 |
| `words`           | list of boxes | words that never move (the head): no stars behind them            |

A box is `{ left, top, right, bottom }`.

### frame

| Field      | Unit      | What it is                                                                              |
| ---------- | --------- | --------------------------------------------------------------------------------------- |
| `time`     | s         | seconds of motion so far. It stands still while paused, at rest or with reduced motion  |
| `step`     | s         | since the last picture, 0.25 at most, 0 when `still`                                    |
| `still`    | bool      | this picture will stay: draw everything at its goal, nothing on its way                 |
| `playing`  | bool      |                                                                                         |
| `resting`  | bool      | untouched for a while: the controls are dim                                             |
| `dragging` | bool      | a finger is changing a value                                                            |
| `covered`  | bool      | a sheet lies over the rows                                                              |
| `sounds`   | list      | those that are on: `id`, `category`, `level` 0 to 1, `drift` a gain around 1            |
| `held`     | or `null` | what is in hand, below. `null` when nothing is, or its knob isn't on the screen         |
| `rows`     | or `null` | `top, bottom` of the rows as far as they can be seen; it changes when they scroll       |
| `sheet`    | or `null` | the box of the open sheet, also while it slides                                         |
| `master`   | or `null` | `top, bottom` of the bar of the master volume                                           |
| `quiet`    | list      | boxes of the number, the words beside it and notices: keep it dark and calm behind them |

`held`:

| Field    | What it is                                                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`    | another key means that something else was taken                                                                                                         |
| `on`     | `false` when the sound was turned off: its light goes out                                                                                               |
| `place`  | `"row"`, `"sheet"`, or `"master"`, which lies below the scale                                                                                           |
| `knob`   | `x, y`, its middle                                                                                                                                      |
| `seen`   | 0 to 1: how much of the knob isn't hidden by the foot, a sheet or the edge                                                                              |
| `bar`    | `from, to`: the filled part of its bar                                                                                                                  |
| `needle` | `x`, `from, to` the ends of the scale, `fillFrom, fillTo` its filled part, or `null`. The ends can lie thousands of pixels outside: clamp before a loop |
| `since`  | seconds since it was taken, 60 at most; 60 at the start and when `still`                                                                                |

### When pictures are due

The driver (`src/features/theme/scene-driver.js`) decides; a scene never asks for one.

- While playing: 8 a second.
- After any change, also while paused: as fast as the screen for 0.8 s, longer while something it
  measures still slides. Then a `still` picture, unless it plays.
- With reduced motion: only one `still` picture after each change. At rest and paused: nothing
  more after the last one. That one may stay for hours, so it must look good.

So move with `time`, slow and in few steps, and let things follow with
`value = still ? goal : approach(value, goal, step, 0.15)`. Use a pace of 0.2 s or less; what
takes longer jumps at the end when paused. The same `still` frame must always give the same
picture, whatever was drawn before it.

The driver also fades from one theme to the next, and the picker shows a sample of each: your
scene on a screen of 132 x 300, cut out around the top of the foot.

### Budget

- `draw`: **2 ms** on a desktop, about 12 ms on a slow phone. Over 24 ms, 8 times in a row, and the
  scene gets only still pictures until the app is opened again.
- `scene` and `layout` together: **30 ms** on a desktop. It is felt as a hitch when a theme is
  chosen or the phone is turned.
- Brightness: a mean relative luminance of 0.035 for the whole screen at most, 0.5 for the
  brightest pixel. Words need 4.5:1 against the brightest pixel behind them. Nothing flashes.

## The pixel art kit

- `kit/layer.js`: `Layer` (`put`, `rect`, `ramp` for dithered gradients), `dither`
- `kit/math.js`: `clamp`, `mix`, `ease`, `approach`, and `hash`, `noise`, `noise2` in place of
  chance
- `kit/logo.js`: `backHill`, `frontHill`, `paintMoon`: the shapes of the icon
- `kit/nature.js`: `paintPine`, `cloudLayer`, `flameLayer`, `glowLayer`
- `kit/sprites.js`: the keeper, his cat, a lantern; `spriteLayer`, `PALETTE`

Something only one theme needs belongs in the folder of that theme.
