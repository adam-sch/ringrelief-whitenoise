# 0010: One screen of bars, and three ways to the fine scale

Date: 2026-12-24. Status: accepted. Replaces the screens of 0008; its rules for drawing outside
React stay. Goes with 0009.

## Context

The three themes (PLAN §7, decision 47) share one set of controls. In each a sound is a flat bar
as wide as the screen, and a finer scale belongs to the bar in hand. They differ in where that
scale is. A value must never change by accident: not on a tap, not when a finger lifts, and not
on a row that has just moved under it.

## Decision

- **One screen.** The rows scroll; the foot (what is in hand, master volume, five keys) stays.
  Everything else is a sheet over the rows. A sheet is not modal: the foot stays in use, and a key
  closes its own sheet.
- **A touch takes a bar and never changes it;** a drag takes and sets it in one movement. `Bar.jsx`
  is that everywhere, also in sheets. `Mixer.jsx` gives it one object (`bind`) per value.
- **One model for the scale** (`scale-view.js`): the needle always stands at the value. The three
  ways differ in where that is: `"middle"` of the screen, or straight `"under"` the knob, or the
  same in the `"row"`.
- **`"under"`** (`number-side.js`): the number and the name trade sides when the needle comes close
  to the number, with different limits for a finger that is down and one that has left, and never
  during a fine drag.
- **`"row"`** (`row-room.js`): there is one room between the rows. A bar above it opens downward,
  one below it upward, so the bar under the finger does not move and nothing moves after lifting.
  Rows that moved ignore touches until 250 ms after they have come to rest. An open bar closes
  after 14 seconds without a touch, but not while its slider has the keyboard.
- **The fine slider for the keyboard is at the foot in every theme,** so the order of the controls
  is the same. Enter goes there from a bar, Escape goes back.
- **Turning a sound off** closes its detail. Its row stays, with "Turn on", and the foot offers Undo,
  until the list of sounds or mixes has been open or a mix was loaded.
- On a low screen (up to 500 px) the scale leaves its place to the sheets in which nothing is set.

## Rejected

- Undo in the heading of a sheet: it stands at the foot already, in reach of the thumb.
- A bar that opens at a fixed place near the thumb: the finger would no longer be on the value it
  touched.
- An undo for the timer: "Cancel timer" and the quick choices are in the same sheet.
- Three components for the three ways: every fix to a drag would have to be made three times.
