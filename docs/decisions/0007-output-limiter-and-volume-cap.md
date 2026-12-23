# 0007 — Output limiter, volume cap, and mixes that keep the volume

- **Status:** Accepted
- **Date:** 2026-12-23

## Context

ringrelief plays for hours, often overnight and through headphones. Three things could
make it louder than expected: many sounds adding up, a sudden peak in a recording, and
loading a mix that was saved at a higher master volume (also from the lock screen, or
from someone else's link).

## Decision

- **Limiter.** The last stage before the output is a `DynamicsCompressorNode` set up as a
  limiter: threshold −3 dB, knee 0, ratio 20, attack 3 ms, release 250 ms
  (`src/lib/audio/limiter.js`). It is always on and has no control.
  A lower threshold would protect a little more, but would also start to change loud mixes
  that did not clip before.
- The node adds make-up gain by itself and offers no way to turn that off. The Web Audio
  spec defines it as 0.6 of the reduction a full-scale signal gets, which is 0.6 × 2.85 dB
  = 1.71 dB for these settings. A fixed gain of −1.71 dB after the compressor takes it back
  out, so a mix whose peaks stay below −3 dB sounds exactly as it did without the limiter.
- **Volume cap.** The current master volume can be set as the maximum. The master slider
  then stops there, and the engine applies the lower of the master volume and the cap.
  It is off by default and stored per device under its own key, because it depends on the
  speaker or headphones in use. It is never part of a mix or a share link.
- **Mixes keep the volume.** Loading a mix leaves the master volume and the master balance
  as they are. The stored format still has both fields, so older mixes and links work.
- **Slow rises.** When the master level goes up for any reason other than the slider
  (playback starting, the cap being lifted), it does so with a 0.3 s time constant.
  Slider moves keep the short one.
- **A new pure tone starts lower**, at 33% instead of 50%. At the same setting a pure tone
  is about 11 dB hotter than the other sounds. Turning it down in the engine was rejected:
  tone levels in saved mixes were set by ear, and all of them would have become quieter.

## Consequences

- Loud combinations are held back near −3 dB instead of clipping. A peak shorter than the
  attack time can still get through above it.
- With several loud sounds on, the limiter can work continuously, and then turning one
  sound up lowers the others slightly.
- A mix no longer brings its own overall loudness. Differences between mixes have to come
  from the volumes of their sounds.
- The trim depends on the make-up formula in the spec. A browser that used another one
  would only be off by a fixed level.
