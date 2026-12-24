# ringrelief — Project Plan

> Status: phases 1 to 7 are built and in nightly use; the current state is in the task list.
> Companion task list: [`../TODO.md`](../TODO.md)

## 1. Goal

A personal, browser-based sound mixer for tinnitus relief. Layer several sounds,
set each one's volume, and **tune the pitch (frequency) of a sound to match the
ringing in your ears**. Playback is continuous, with no audible loop seams.

- **Primary device:** an Android phone (Chrome). Also desktop browsers on PC and macOS.
  iOS is out of scope.
- **Hosting:** always on at home, reached over a private network (decision 18).
- **Secondary goal:** a React refresher that shows current, clean practices. The code
  will be reviewed.

## 2. Tech stack

| Concern         | Choice                                                                                       | Why                                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework       | **Next.js 16** (App Router)                                                                  | Current recommended React framework; runs anywhere with `next start`.                                                                                  |
| UI library      | **React 19**                                                                                 | Ships with Next 16.                                                                                                                                    |
| Language        | **JavaScript (ES modules) + JSDoc**                                                          | No TypeScript. JSDoc on public functions gives editor hints without a build step.                                                                      |
| Styling         | **Tailwind CSS v4**                                                                          | Configured in CSS with `@theme` (no `tailwind.config.js`). The theme is decision 27.                                                                   |
| Audio           | **Web Audio API** (native, no library)                                                       | Exact gain and frequency control, plus noise generated in real time. Details in §4.                                                                    |
| State           | **`useReducer` in a custom hook** (`useMixer`)                                               | The mixer state is small and used in one place, so props are enough. Add Context only if prop drilling becomes a problem; Zustand if it grows further. |
| Persistence     | `localStorage`                                                                               | Saves the last mix and presets. No backend.                                                                                                            |
| Lint / format   | **ESLint flat config** (`eslint-config-next`) + **Prettier** + `prettier-plugin-tailwindcss` | Standard setup. The Tailwind plugin sorts class names automatically.                                                                                   |
| Unit tests      | **Vitest** + **React Testing Library**                                                       | Fast and ESM-native.                                                                                                                                   |
| E2E             | **Playwright**                                                                               | Smoke tests in a real browser.                                                                                                                         |
| Package manager | **pnpm**                                                                                     | Faster installs, strict dependency resolution, and a disk-efficient store. Pinned via `packageManager` in `package.json`.                              |
| Node            | Pinned with `.nvmrc` and `engines`                                                           | So Vercel, the Mac server, and every dev machine run the same version.                                                                                 |
| CI (later)      | GitHub Actions: lint, test, build                                                            | Quality gate.                                                                                                                                          |

Explicitly **not** included for now: TypeScript, a component library, a database,
auth, or an audio library (Howler, Tone.js).

## 3. Proposed folder structure

```
ringrelief-whitenoise/
├─ AGENTS.md                 # Tool-agnostic AI instructions (single source of truth)
├─ CLAUDE.md                 # Claude Code entry point → imports AGENTS.md + Claude-specific notes
├─ TODO.md                   # Running task list (you + Claude)
├─ docs/
│  ├─ PLAN.md                # This file
│  └─ decisions/             # Short ADRs ("why we chose X")
├─ .claude/
│  ├─ settings.json          # Shared, committed: permissions allowlist, hooks
│  ├─ settings.local.json    # Personal, git-ignored
│  ├─ skills/                # Project skills (added when a workflow repeats)
│  └─ agents/                # Project subagents (added when needed)
├─ .idea/                    # Committed (shared across your machines); its own .gitignore excludes personal state
├─ public/
│  ├─ worklets/              # AudioWorklet processors (see ADR 0001)
│  └─ sounds/                # Recorded loops, once sourced (Phase 4)
├─ src/
│  ├─ app/                   # Next.js routes: layout.js, page.js, globals.css
│  ├─ components/            # Shared UI components (created once something is shared across features)
│  ├─ features/mixer/        # Mixer feature: reducer, storage, engine sync, hook, components
│  ├─ lib/audio/             # Framework-free audio engine (no React imports)
│  │  ├─ engine.js           # AudioContext, master gain, add/remove/update channels
│  │  ├─ sources/            # Source factories (noise, tone, later buffer loops)
│  │  └─ testing/            # Web Audio fakes for unit tests
│  └─ data/sounds.js         # Sound catalog
└─ colocated *.test.js
```

**Main architecture rule:** the audio engine in `src/lib/audio` is plain JavaScript
and does not import React. React talks to it through a single hook (`useMixer`).

## 4. Audio approach

- **One `AudioContext`**, created on the first user gesture (browser autoplay rules).
- **Channel graph:** each active sound gets its own channel:
  `source → filter (pitch) → GainNode → balance → master GainNode → master balance → destination`.
- **Generated noise** (white, pink, brown) comes from an **AudioWorklet**: no files,
  never repeats, no seams.
- **Pitch matching** is the core tinnitus feature. "Pitch" means different things
  for different sources:
  - **Tone** (sine, maybe others later): an `OscillatorNode` whose frequency is the
    pitch. This is used to _find_ your tinnitus frequency.
  - **Noise:** noise has no single pitch. We "tune" it with a `BiquadFilterNode`:
    - _band-pass_ centers the noise on your frequency, or
    - _notch_ removes your frequency from the noise ("notched noise").

    Which of these to offer is a decision for later (see §7).

  - Frequency changes ramp smoothly (`setTargetAtTime`) to avoid clicks. The slider
    maps logarithmically so it matches how we hear pitch, with fine-tune steps for
    exact matching.
- **Volume** ramps smoothly on a perceptual curve. A master volume cap protects your
  hearing.
- **Recorded sounds** (Phase 4) are decoded into an `AudioBuffer` and looped with
  `AudioBufferSourceNode.loop = true`, which loops gaplessly.
- **Android background playback:** we'll use the **Media Session API** (lock-screen
  controls and metadata) and check that audio keeps playing with the screen off
  (TODO item). If Chrome suspends Web Audio in the background, we'll route the
  output through a `MediaStreamAudioDestinationNode` into an `<audio>` element.

## 5. AI tooling files

| File                             | Committed? | Purpose                                                                                                                               |
| -------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md`                      | ✅         | Open, cross-tool standard (Codex, Cursor, Copilot, and others). Holds project overview, commands, conventions, and rules. Kept short. |
| `CLAUDE.md`                      | ✅         | Claude Code reads this file. It imports `@AGENTS.md` and adds only Claude-specific notes.                                             |
| `CLAUDE.local.md`                | ❌ ignored | Your personal notes for Claude.                                                                                                       |
| `.claude/settings.json`          | ✅         | Shared permissions (e.g. allow `pnpm lint`, `pnpm test`) and hooks.                                                                   |
| `.claude/settings.local.json`    | ❌ ignored | Your personal overrides.                                                                                                              |
| `.claude/skills/<name>/SKILL.md` | ✅         | Repeatable workflows. Added only when a workflow actually repeats.                                                                    |
| `.claude/agents/<name>.md`       | ✅         | Focused subagents. Added only when needed.                                                                                            |
| `.mcp.json`                      | ✅         | Project-scoped MCP servers (e.g. Playwright for UI checks).                                                                           |
| `docs/decisions/*.md`            | ✅         | Short ADRs explaining _why_, for people and agents.                                                                                   |

`AGENTS.md` records the facts about the repo, and the Claude-specific files only add
to it. Neither repeats what the code or `package.json` already says.

## 6. Phases

1. **Foundation:** scaffold Next 16 + Tailwind v4 (JS, `src/`, App Router) with pnpm,
   ESLint + Prettier, Vitest, `.nvmrc`, `.gitignore`, AI files, first commit.
2. **Audio engine MVP:** engine module, white/pink/brown worklet, tone source,
   per-channel gain and pitch filter, master volume, play/pause, unit tests.
3. **Mixer UI (unstyled):** tiles to toggle sounds, a volume slider and pitch control
   per channel, master control, saved last mix.
4. **Recorded sounds:** you source high-quality, varied recordings; we add
   buffer-loop playback.
5. **Theme & design:** pick a visual direction and build design tokens in `@theme`.
6. **Tinnitus features:** frequency-matching flow, presets, sleep timer and fade,
   volume cap.
7. **Ship:** deploy to Vercel and/or the Mac, PWA manifest (installable on Android),
   CI, Playwright smoke tests.

## 7. Decisions log

| #   | Question                    | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Main device                 | Android phone (Chrome), plus PC and macOS browsers. No iOS.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2   | Mixing                      | Several sounds at once, each with its own volume and pitch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3   | Sound sources               | Generated noise and tone, plus recorded loops (see 16).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 4   | Package manager             | pnpm                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 5   | Name                        | `ringrelief` (lowercase)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 6   | Repo                        | Placeholders removed. `.idea/` stays committed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 7   | Content                     | No made-up or placeholder content: no fake copy, sounds, or data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 8   | File extensions             | `.jsx` for files with JSX, `.js` for plain logic (Vite won't parse JSX in `.js`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 9   | React Compiler              | Enabled (Next 16 option). No manual `useMemo`/`useCallback` unless profiling says so.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 10  | Node                        | `.nvmrc` = 24 (LTS); `engines` = `>=24`, so local Node 26 also works.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 11  | Fonts                       | System fonts until a theme is chosen (scaffold's Geist removed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 12  | UI building blocks          | Tailwind + native HTML elements (`button[aria-pressed]`, `input[type=range]`). No component library; revisit headless components (Radix / Base UI) at the theme stage.                                                                                                                                                                                                                                                                                                                                                                             |
| 13  | Client-only mixer           | Rendered with `next/dynamic` `{ ssr: false }` so saved settings load without a hydration mismatch.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 14  | Noise pitch                 | Each noise sound chooses Off, Band-pass, or Notch, tuned with the same pitch control as the tone.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 15  | Balance                     | Left/right balance per sound and on the master, built as a true balance control (not `StereoPannerNode`) so stereo noise stays decorrelated. See ADR 0002.                                                                                                                                                                                                                                                                                                                                                                                         |
| 16  | Recorded sounds             | Rain, crickets/night insects, water, fan/hum. Licenses: CC0 or CC-BY only (CC-BY credited in the app). Sourced mainly from Freesound. Replaces the synthesized crickets and rain (PR #5, dropped).                                                                                                                                                                                                                                                                                                                                                 |
| 17  | Recording filters           | Every recording gets the same Off / Band-pass / Notch filter and pitch control as the noise sounds. All 24 shortlisted recordings ship; Adam removes ones he dislikes.                                                                                                                                                                                                                                                                                                                                                                             |
| 18  | Hosting (first)             | Always-on on hamhub: systemd user service `ringrelief` runs `next start` on port 3300 from `~/services/ringrelief-live`, a link to whichever of the two worktrees `~/services/ringrelief` and `~/services/ringrelief-b` is live; `ringrelief-deploy [branch or commit]` builds in the other one, moves the link only if the build succeeds, and steps back if the site does not answer (since 2026-12-23). HTTPS (required for AudioWorklet on phones) via Tailscale Serve at `https://hamhub.taileaf539.ts.net:8443`.                             |
| 19  | OS media controls           | Output plays through a hidden `<audio>` element fed by a MediaStream, so Android shows lock-screen controls; Media Session supplies the title and play/pause. See ADR 0004.                                                                                                                                                                                                                                                                                                                                                                        |
| 20  | UI pass                     | Before real styling: sounds are on/off buttons by category; only sounds that are on show controls; Play and master volume pinned; balance has 10% step buttons and snaps to center.                                                                                                                                                                                                                                                                                                                                                                |
| 21  | Claude's corner             | Features Claude chose (Adam asked for a few): a sleep timer (15/30/60/90 min, fades out over the last minute, then pauses; pausing cancels it), saved mixes by name in localStorage, and "Notch other sounds at <tone pitch>" on the tone card for matching the ringing then notching it out.                                                                                                                                                                                                                                                      |
| 22  | Pitch shift, tone           | Recordings get a ±12-semitone pitch shift (playback rate, so speed changes too); noise and recordings get a darker/brighter Tone tilt. Both sit in a folded "Shape the sound" section on each card. See ADR 0005.                                                                                                                                                                                                                                                                                                                                  |
| 23  | Filter width                | Narrow / Medium / Wide (Q 4 / 1 / 0.35), shown when a filter is on. Medium is the old fixed Q = 1. No automatic level make-up for band-pass.                                                                                                                                                                                                                                                                                                                                                                                                       |
| 24  | Claude's corner 2           | Lock-screen previous/next step through saved mixes (the mix name shows as the album); Gentle drift (each sound glides to a new level between −4 and +1 dB every 8 s, saved with the mix); Space toggles playback on desktop when no control has focus.                                                                                                                                                                                                                                                                                             |
| 25  | Find my pitch               | Phase 6 frequency matching, first version: on the Pure tone card, 8 higher/lower answers halve the 125 Hz–16 kHz range in octaves (ends within ~0.1 octave), then octave-lower/higher checks for octave confusion and the existing ±10-cent fine-tune.                                                                                                                                                                                                                                                                                             |
| 26  | Share a mix                 | Saved mixes are per browser, so "Copy link to current mix" puts the mix in the URL fragment (`#mix=`, base64url JSON of only non-default settings; never sent to the server). Opening such a link offers "Load it / Not now" and clears the fragment.                                                                                                                                                                                                                                                                                              |
| 27  | Theme                       | "Pine night" (design B3): dark pine greens, linen text, sage accent, gradient ramp card borders, faint linen weave, slow 900 ms transitions. Logo: crescent moon rising over sage hills (logo 4), animated 14 s, still for reduced motion. Fraunces headings, Inter body, self-hosted by `next/font`. Dark only. PWA manifest and icons added.                                                                                                                                                                                                     |
| 28  | Offline                     | A service worker keeps the app and every loop on the device after one online visit, so the mixer works with no connection to hamhub. Network first for pages, saved copy first for build output and sounds (ADR 0006).                                                                                                                                                                                                                                                                                                                             |
| 29  | Browsing sounds             | Categories follow the sound library's 17 (plus Noise, Tone, Claude's picks); empty ones stay hidden until loops land. The main screen shows a category whole if it has at most 4 sounds, otherwise its curated picks (`top`: steadiest loops by `analyze.py`, no sudden events then least loudness swing) plus any sound that is on, and "N more". Every sound is in an "All sounds" sheet (native modal dialog) with search and category filters. A star per sound overrides the default and is kept per device. Offline keeps saving every loop. |
| 30  | Library loops               | 50 of the 112 downloaded originals became loops (93 in total, about 80 MB saved for offline use). Kept: calmest 90 s window with few sudden events, energy below 60 Hz under 60%, no anti-phase stereo, a level no quieter than what already ships, and content that matches the category. Loops left far quieter than the rest by loud transients were dropped. Curated picks were recomputed with the rule in decision 29. Nobody has listened to them yet.                                                                                      |
| 31  | Shaping the drift           | While drift is on: how far (depth 0.25 to 2.5), how often (4 to 60 s), side to side (off by default), and "Keep steady" per sound. The original drift stays the default and one button returns to it; mixes and links saved before sound the same. A deeper drift only gets quieter: the rise stays at +1 dB at most, so it cannot carry a sound further above its set volume.                                                                                                                                                                     |
| 32  | Night use                   | Adam's rules (2026-12-23): nothing bright, since the app is used while falling asleep, and full-width sliders that set a sound very accurately. Shipped as: sliders from edge to edge that move by the distance dragged, 5 and then 20 times finer as the finger moves away; holding still during a drag makes the rest of it 10 times finer; the roll of a lifting finger is ignored; scrolling over a slider never changes it; a dimmer palette (amends decision 27).                                                                            |
| 33  | Loading a mix               | Never changes the master volume or balance, so a mix can't suddenly be louder than what was playing. Claude's choice, open to change.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 34  | Loudness safety             | Output limiter always on at −3 dB. The volume cap is per device and off until set. A new pure tone starts at 33%; tones in existing mixes keep their level. See ADR 0007. Rejected: trimming the tone in the engine, and per-recording level cuts, because both would change how saved mixes sound. Claude's choices, open to change.                                                                                                                                                                                                              |
| 35  | Protecting saved data       | Two open tabs no longer overwrite each other; delete, load and restore can be undone; mixes and stars can be backed up to a file and restored; damaged data is set aside, not overwritten.                                                                                                                                                                                                                                                                                                                                                         |
| 36  | Mistakes in the dark        | Errors show in the pinned bar with "Try again" and "Dismiss"; a double tap turns off only one sound; "Find my pitch" has "Back"; a new search looks in every category.                                                                                                                                                                                                                                                                                                                                                                             |
| 37  | Next design                 | Adam asked for five design concepts to choose from (2026-12-23). The theme stays as it is until he has chosen.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 38  | Direction: Loom             | Of the five, Adam prefers C "Loom" and asked for three more versions: slightly brighter, cleaner, more modern and simpler (2026-12-23). They are Thread, Ribbon and Swatch. Not yet chosen; the theme stays as it is until then.                                                                                                                                                                                                                                                                                                                   |
| 39  | Version 1 of the new design | Adam chose Loom 3 "Swatch" and approved building it and putting it live (2026-12-23), as version 1 to iterate from: smooth, calm transitions, subtle effects, slight motion, a night sky with stars and clouds, more orange, an off-white. One screen that does not scroll: a thread per sound, one instrument that sets whatever is in hand (rail for the whole range, fine scale below), keys for Timer, Drift, Play, Mixes and Sounds. Replaces the look of decision 27 and the layout of decision 20. See ADR 0008.                            |
| 40  | Choices within version 1    | Claude's, open to change. The master volume is taken in hand like a sound, so it has a fine scale too. Undo and redo per value, for the visit. A sound that was turned off stays in view with "Turn on" until something else is taken. Nudge buttons and snapping to center are gone: the fine scale and a "Center" button do that. A mix is drawn as a constellation. The moon sets over the last hour of the sleep timer. The threads swell with the drift that is really playing. Controls dim after a minute without a touch while playing.    |

### Still open

- Tone shapes for matching: pure sine for now. Band-pass noise already gives a
  narrow-band noise option; the guided matcher (decision 25) uses the sine.
