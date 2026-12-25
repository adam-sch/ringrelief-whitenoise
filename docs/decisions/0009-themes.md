# 0009: Themes draw, controls work

Date: 2026-12-24. Status: accepted. Amends 0008 (the sky was markup only; now it is a canvas
that stands still at rest).

## Context

Adam wants three designs, each as a theme: "Lantern" (shown to him as "Light"), "Water" and
"Timber" (PLAN §7, decisions 45 to 47). All three have flat, full-width bars over a pixel-art
valley at night. They differ in the picture, the colors, and in how a bar leads to its fine
scale. The app must stay as exact and as calm in each, a theme must never touch the sound or
a saved mix, and a fourth theme should be cheap and safe to add.

## Decision

**One set of controls.** Rows, bars, fine scale, sheets, keys, gestures and words are the same
React components in every theme, and they are complete and readable without any picture. A
theme cannot add, remove or rename a control.

**A theme is a folder,** `src/themes/<id>/`, that exports one object:

| Part     | What it is                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------- |
| `id`     | stable, stored in the browser; never reused or renamed                                         |
| `name`   | shown in the picker                                                                            |
| `line`   | one line that says what it looks like                                                          |
| `colors` | every color token by name, with a dye per category of sound; the only place colors are written |
| `scale`  | where the fine scale and its needle are: `"middle"`, `"under"` the knob, or in the `"row"`     |
| `scene`  | `(kit) => Scene`, plain JavaScript that draws                                                  |

`src/themes/list.js` lists ids, names, colors and the default without any scene code, so that
the server can use it. Shape goes in `<id>.css`, every rule below `[data-theme="<id>"]`, with
tokens for colors. A theme has no files besides JavaScript and CSS: the offline copy keeps only
what the page has loaded, so an image of a theme not in use would be missing.

**The CSS variables are made from `colors`** into one style element: the default on `:root`,
each theme below its attribute. A test finds colors written anywhere else.

**A scene only draws.** For each picture it gets a description made fresh: a layout (sizes,
where the logo, rows, foot, scale and Play are) and a frame (time, playing, sounds with category,
level and drift, what is in hand with its knob and needle). It never touches the DOM. Lint
allows files in `src/themes/` to import only from there, and bans the browser's globals and
`import()` in them.

**One driver runs every scene** (`scene-driver.js`):

- It draws in steps, about 8 a second, only while playing, visible and not at rest. Paused, at
  rest, hidden or with reduced motion there is no timed drawing, but one still picture after
  any change: a value, the size, the theme, a restored canvas. Unless motion is reduced, the
  picture first follows the change until it has come to rest (0.8 s, or as long as a sheet or the
  scale still slides), also while paused: otherwise it would show where things were on their way.
- In forced colors and in a very low window (ADR 0010) there is no picture and nothing is drawn.
- It catches every error of a scene, clears the canvas and leaves the plain page color. It
  tries again after a new size or when the page is shown again, 3 times at most. An error
  boundary around the picture keeps it apart from the mixer, which holds the sound.
- After several draws over budget it keeps a still picture. A scene that never returns is not
  covered; the tests are the guard against that.
- It caps the size of the canvas and measures the layout itself. `data-scene="on"` is set after
  the first good picture; only then may a control let the picture show through.

**The choice belongs to the device,** like the volume maximum: its own key, stored as JSON, not in
mixes, links or backups, because loading one of those at night must not change how bright the
room is. It is read when the page loads and written only when the user chooses. An id this version
does not know shows the default and stays stored. Blocked storage keeps the choice for the visit.

**No flash of another theme.** A small script in the page's head, made from the list, sets the
attribute before anything is painted. `applyTheme` sets the same attribute and the color of the
browser bar, and the mixer calls it again when it mounts, since a hydration that had to recover
resets both. The splash of the installed app has one fixed color: the manifest cannot follow.

**The mixer does not mount again when the theme changes,** so sound, timer and undo go on. The
picker is a small sheet with one button per theme, opened from the logo. Focus stays on the
button; the picture fades over, and a second choice replaces the first.

**Every theme passes the same tests.** A contract test runs over the list: the shape of the
object, contrast of the token pairs, brightness by role (grounds, words, lit parts), rules that stay
below their attribute, and scenes on a fake canvas with 0, 1, 5 and 12 sounds, every category, odd
sizes and nothing in hand. Browser tests take the same path in each theme and measure what a
unit test cannot: contrast of words over the finished picture, its mean brightness and the size of
every control (`e2e/pictures.spec.js`), and that switching while playing leaves the sound alone.
The time per picture is not tested: a machine without a graphics chip says nothing about a phone.
There the driver's budget is the guard.

## Rejected

- Three separate layouts: every fix to a slider would have to be made and tested three times.
- Themes as CSS only: the light, the water and the opening bar follow a value.
- Loading themes on demand: one more thing that can be missing offline.
- The theme in mixes, links or backups, and other tabs that follow: see above. An older tab would
  also fall back to the default when a newer one chose a theme it doesn't know.
- Letting the user set colors: the limits on brightness and contrast would be gone.
