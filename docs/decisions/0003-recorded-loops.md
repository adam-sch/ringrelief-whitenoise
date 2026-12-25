# 0003 — Recorded sounds as prepared Opus loops

- **Status:** Accepted
- **Date:** 2026-12-10, revised 2026-12-23 (smoothing the join)

## Context

The synthesized crickets and rain (PR #5) didn't sound real enough, so rain, night
insects, water, and fan sounds come from field recordings instead (PLAN §7, decision 16).
A masking sound plays for hours, so it must loop with no audible seam and no
distinctive events (a car, a bird, a thump) that the ear learns to wait for.

## Decision

- **Source:** Freesound, CC0 or CC-BY only. Each sound in `src/data/sounds.js` carries
  its credit (title, author, link, license), and the app shows it in the details of that sound.
- **Preparation, offline, once per file:** choose the calmest stretch (screened by
  measuring loudness events, swing, rumble, and tonal peaks; then auditioned), crossfade its
  tail into its head with an equal-power curve so the end flows into the start, high-pass
  at 25 Hz, and scale toward the generated noise level (≈ −14 dBFS RMS). A lookahead
  limiter holds peaks at −1 dBFS but may take off at most 8 dB, so spiky sounds (close
  raindrops) keep their texture and sit somewhat lower. Per-file details: `docs/sounds.md`.
- **Format:** Ogg Opus, 48 kHz stereo, 128 kb/s. Opus is efficient for broadband noise,
  and Ogg Opus carries its encoder delay (pre-skip), so `decodeAudioData` returns exactly
  the samples that were encoded. MP3 and AAC add padding that leaves a gap at the loop point.
- **Playback:** fetch and decode into an `AudioBuffer`, cached per URL for the life of the
  `AudioContext`; play it with `AudioBufferSourceNode.loop = true`, starting at a random
  position and fading in (`src/lib/audio/sources/recording.js`).
- **Smoothing the join, while loading** (`src/lib/audio/loop-seam.js`): the loop ends 20 to
  50 ms early, and what would have played there is blended into the start. Opus encodes the
  two ends without knowing about each other, so even a well-prepared file can tick once
  per loop. Doing this in the player covers every file, present and future, without
  encoding or downloading any of them again.

## Consequences

- Loops are sample-accurate, with no gap at the loop point. Measured on all 93 loops
  (bursts within 25 ms of the join, in four frequency bands, against what is usual inside
  the same loop): six stood out by 13 to 38 dB before
  smoothing; none does so audibly after it. The largest left is in `crickets-night-call`,
  below 250 Hz and about 50 dB under the loop's own level. Measured, not listened to.
- Decoded audio is uncompressed: about 23 MB per stereo minute at 48 kHz. Loops are kept
  near a minute, so several sounds at once stay well within a phone's memory.
- A minute is long enough that a steady texture doesn't sound repetitive. Sounds with
  memorable events need a longer loop or a different recording.
- Loading is asynchronous, so a recording starts a moment after its toggle on first use.
  A failed load is reported through the engine's `onChannelError`.
- Safari decodes Ogg Opus only from version 18.4. macOS is secondary and iOS is out of
  scope, so this is acceptable.
