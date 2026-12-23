# 0004 — Play through a media element for OS media controls

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

On Android, Chrome shows lock-screen and notification media controls only while an
`<audio>` or `<video>` element plays audible sound. Audio from Web Audio alone gets no
controls, and it is more likely to stop when the screen turns off. ringrelief is meant
to play for hours with the phone locked.

## Decision

- The engine sends its final output (after the master balance) into a
  `MediaStreamAudioDestinationNode`. A hidden `<audio>` element, never added to the
  page, plays that stream (`src/lib/audio/media-output.js`).
- `play()` starts the element inside the user's gesture. `pause()` pauses it only after
  the fade-out, so the fade isn't cut off.
- If something else pauses the element (the OS during a call, the browser's controls),
  the engine treats it as an interruption, like a suspended `AudioContext`: it fades to
  silence and suspends the context, so nothing renders unheard all night.
- If the element then starts again without the engine asking (the call is over), playback
  resumes, unless the user paused or the sleep timer ran out in between. The sleep timer
  keeps its end time through an interruption.
- If the element refuses to play, the engine reconnects to `context.destination` and
  carries on without OS controls.
- The mixer sets Media Session metadata (the names of the sounds that are on) and the
  play, pause, and stop handlers (`src/features/mixer/media-session.js`).

## Consequences

- Lock-screen, notification, headset, and media-key controls work wherever the browser
  supports Media Session.
- The stream adds some output latency. Nothing here needs low latency.
- Needs checking on a real Android phone: controls on the lock screen, and playback
  continuing with the screen off.
