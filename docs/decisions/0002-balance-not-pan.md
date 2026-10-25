# 0002 — Stereo balance, not panning

- **Status:** Accepted
- **Date:** 2026-10-25

## Context

Each sound and the master output need a left/right control, for example to favour the
ear with tinnitus. Web Audio offers `StereoPannerNode`, but for **stereo** input it
pans rather than balances: moving left mixes the right channel into the left. The
noise sources are deliberately stereo, with independent left and right generators so
they sound spacious, and panning would collapse them toward mono.

## Decision

Build a balance stage (`src/lib/audio/balance.js`) like an amplifier's balance
control: input → channel splitter → per-side gain → channel merger.

- Turning toward one side lowers the other side and leaves the favoured side at full
  level. The response is linear in amplitude: halfway is −6 dB, and the far end is silent.
- The input is forced to two channels with `speakers` interpretation, so mono sources
  (the tone) are copied to both sides first.

## Consequences

- Stereo noise stays decorrelated at any balance setting (measured: L/R correlation
  ≈ 0 at centre and at 50% left).
- Five nodes per balance stage instead of one. That's negligible for a handful of channels.
- Moving a sound fully to one side silences the other ear rather than moving the sound
  across. That's the intended behaviour for this app.
