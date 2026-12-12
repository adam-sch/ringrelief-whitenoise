# 0005 — Shift a recording's pitch by changing its playback rate

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

Adam wants to raise or lower a recording's pitch, for example to make a cricket
higher. Web Audio has no pitch shifter. The options are:

1. Change `AudioBufferSourceNode.playbackRate`. Pitch and speed move together, like a
   tape played faster or slower.
2. Shift pitch alone with a granular or phase-vocoder AudioWorklet. Speed stays the
   same, but this adds a worklet, CPU cost on phones, and audible warbling or smearing.
   Broadband sounds such as rain show it most.

## Decision

- Recordings get a **Pitch shift** of ±12 semitones, applied as
  `playbackRate = 2^(semitones / 12)`. Changes glide with `setTargetAtTime`.
- Every sound except the pure tone gets a **Tone** control. It tilts the spectrum
  darker or brighter with a low shelf and a high shelf at 1 kHz moving in opposite
  directions (±8 dB each). At neutral both are flat.
- Generated noise has no pitch to shift: its Tone control and its filter cover the
  same need.

## Consequences

- A shifted recording also plays faster or slower, and its 60 s loop gets shorter or
  longer. For insects the faster chirp goes naturally with the higher pitch.
- No new worklet, and the cost is one parameter per recording.
- If shifting pitch alone is ever needed, option 2 can be added behind the same control.
