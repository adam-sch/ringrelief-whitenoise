# 0008: One instrument, drawn outside React

Date: 2026-12-23. Status: accepted.

## Context

Version 1 of the Loom design (PLAN §7, decision 39) has one place to set any value: a big
number, a rail for the whole range, and a fine scale that magnifies a small piece of it. All
of it follows the finger, and glides when a value changes by itself. Behind it lies a moving
night sky. The phone runs this all night, on battery, while it plays audio.

## Decision

- **Values have one description.** `scales.js` says how a kind of value is dragged, stepped,
  marked and put into words, in units that are even to the ear. `facets.js` maps those units
  to settings. A new kind of value needs an entry in each, and no new control.
- **React holds the settings, `dial-view.js` draws them.** The instrument hands every new
  value to a plain JavaScript view in a layout effect. The view draws the canvases and moves
  the knot, and animates between values without rendering.
- **One gesture.** `use-drag.js` serves threads, rail, fine scale and master volume. Touching
  changes nothing; only a sideways drag does, by the distance dragged. The rules (direction,
  a scroll after all, the roll of a lifting finger) are plain functions in `drag.js`.
- **Native range inputs stay underneath** for the keyboard and screen readers.
- **The sky is markup and CSS.** Only `transform` and `opacity` animate, and only while
  playing, so the phone composites finished layers and paints nothing.
- **The threads show the real drift.** The engine reports each sound's drift gain
  (`driftLevels()`), read twice a second while drift is playing.

- **The volume limit is a stop on the scale**, not a shorter scale, so the same place always
  means the same volume.

## Rejected

- Rendering each frame of a glide with React: many renders for something that isn't state.
- A canvas or WebGL sky: a drawing loop all night.
- Modal dialogs for the panels: the keys, and for some panels the instrument, must stay in use.
- A simulated drift for show: it would not match what is heard.
