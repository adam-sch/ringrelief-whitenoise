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
  during a fine drag. Detail and Undo don't move with them: they stand below the scale, where they
  are also clear of a picture that runs down to the needle.
- **`"row"`** (`row-room.js`): there is one room between the rows. A bar above it opens downward,
  one below it upward, so the bar under the finger does not move and nothing moves after lifting.
  Rows that moved ignore touches until 250 ms after they have come to rest. An open bar closes
  after 14 seconds without a touch, but not while its slider has the keyboard, and not the timer's.
  Its name stays at the foot, with Undo.
- **Fine when in doubt.** On an open bar the whole face sets finely, and 4 px of the bar beside it;
  where the bar opens upward its words as well. The strip of the bar sets the whole range. A line
  parts the two.
- **What is seen is what is touched** (`e2e/touch.spec.js`). Moved rows leave the boxes around them
  behind, so only bars, scales and buttons take a touch (`pointer-events`). Chrome also gives a
  touch to something near it that can be clicked, as far as the finger reaches: so the scale has a
  click handler too, and the tests touch with a finger of true size.
- **Nothing that was tapped becomes something else under the finger.** Words at the foot, the line
  that says what was loaded, a deleted mix and the themes keep their places. Where that is not
  possible `use-double-taps.js` stops a second tap at the same place within half a second, if it
  would hit another control than the first. Twice on the same control counts twice, unless the
  control is marked with `data-once`.
- **At rest** words and bars go down to half together, which leaves every word at 2:1 or more. The
  ground of a sheet stays. Nothing moves or is drawn again then: the drift is still heard, but the
  bars stand at their level until the screen wakes (`e2e/screens.spec.js`). Moving bars kept the
  graphics chip at work all night.
- **The fine slider for the keyboard is at the foot in every theme,** so the order of the controls
  is the same. Enter goes there from a bar, Escape goes back.
- **Turning a sound off** closes its detail. Its row stays, with "Turn on", and the foot offers Undo,
  until the list of sounds or mixes has been open or a mix was loaded.
- On a low screen (up to 500 px) the scale leaves its place to the sheets in which nothing is set.
- **In a very low window** (up to 300 px, or a narrow one wider than high, such as a desktop at 400%
  zoom) the page scrolls as one plain column without a picture (`plain.css`).
- **In forced colors** (`forced.css`) bars, knobs, needles and marks have system colors, and there is
  no picture.

## Rejected

- Undo in the heading of a sheet: it stands at the foot already, in reach of the thumb.
- A bar that opens at a fixed place near the thumb: the finger would no longer be on the value it
  touched.
- An undo for the timer: "Cancel timer" and the quick choices are in the same sheet.
- Three components for the three ways: every fix to a drag would have to be made three times.
