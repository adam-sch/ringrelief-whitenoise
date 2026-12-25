# 0008: One instrument, drawn outside React

Date: 2026-12-23. Status: accepted; its screens are replaced by 0010, its sky by 0009.

**What still stands** after 0009 and 0010: values described once in `scales.js` and `facets.js`,
one gesture in `drag.js`, native range inputs underneath, values drawn outside React (now by
`scale-view.js`), the real drift shown (now by the bars, `use-drift-motion.js`), the volume limit
as a stop, and `use-close-request.js` and `use-keys-in-use.js`. Gone, with their files: the
threads, the shared instrument, a screen per sound, and the sky in CSS.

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

## Update, 2026-12-24: one thing at a time

PLAN §7, decision 42 gives every value a screen of its own instead of one shared instrument
below the threads. The decisions above stand; this is new:

- **The home screen's thread is where the drag begins, and stays in use until it ends.** The
  screen of the sound opens under the finger, so the pointer never changes hands.
- **Threads move by CSS** from their row to where the slider or the neighbor will be.
  `part-threads.js` measures both places once. Which thread is the opened one has to be in the
  render, not set later: whatever measures first already starts the transitions.
- **Escape and Android's Back** close only what is on top (`use-close-request.js`, with
  `CloseWatcher` where there is one).
- **Layout by container queries in `em`** on `.screens`: room lost to a message, to a small
  phone and to large text is the same thing.
- **The frame around a focused slider** shows after a key only (`use-keys-in-use.js`), since
  opening a sound moves the focus there after a touch as well.
- The timer and the drift are scales in `scales.js` like any other value.
