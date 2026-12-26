# TODO

Running task list. See [`docs/PLAN.md`](docs/PLAN.md) for context.
Owner tags: **[You]** = Adam · **[Claude]** = Claude Code · **[Both]** = needs discussion

## Waiting on Adam

Decide:

- [ ] **[You]** Pull request #43: one tap on Play starts pink noise, and the recordings wait for Wi-Fi.
      Merge and deploy it?
- [ ] **[You]** The sleep timer, as it has always been: Pause or a reload cancels it without a word, and
      it counts down before Play is pressed. Keep it so, or let it wait and go on?

On the phone:

- [ ] **[You]** Use the new design for a night on the phone and say what to change
- [ ] **[You]** Try on the phone: the new sliders, the drift controls, a call or alarm interrupting playback, and whether levels sound as before
- [ ] **[You]** On the phone: Android's Back goes one step back, and the first touch on the dimmed screen only wakes it
- [ ] **[You]** On the phone: open the app online and leave it open for a few minutes, then try it with Tailscale off
- [ ] **[You]** Try it on your Android phone at `https://hamhub.taileaf539.ts.net:8443` (Tailscale on)
- [ ] **[You]** Check that playback continues on Android with the screen off
- [ ] **[You]** On the phone: lock-screen controls appear, and play/pause from them works

By ear, or whenever:

- [ ] **[You]** Listen first to these loops, which measurements flagged (nobody has listened): `crickets-montenegro-beach` (sudden wave jumps), `fan-airplane-beijing-moscow` (probable voices), `wind-basement` (buzzer-like bursts), `heartbeat-61` (one beat repeated)
- [ ] **[You]** Then these, which have events that could wake a sleeper: `thunder-storm`, `purr-loud`, `claude-fireplace`, `ocean-almeria`, `thunder-distant-storm`, `wind-cactus`, `thunder-country`
- [ ] **[You]** Remove recordings you don't like (delete the catalog entry, its file in `public/sounds/`, and its row in `docs/sounds.md`)
- [ ] **[You]** Try Claude's corner; keep, change, or drop each feature
- [ ] **[You]** Listen to the new loops and prune; adjust curated picks with stars

## Now — Foundation (Phase 1)

- [x] **[You]** Review plan and answer open questions
- [x] **[Claude]** Update plan with decisions
- [x] **[Claude]** Remove placeholder `index.js` / `package.json`
- [x] **[You]** Install pnpm (`npm install -g pnpm`) so Claude can scaffold
- [x] **[Claude]** Scaffold Next 16 + React 19 + Tailwind v4 (JS, App Router, `src/`) with pnpm
- [x] **[Claude]** Pin Node (`.nvmrc` + `engines`) and pnpm (`packageManager`)
- [x] **[Claude]** ESLint flat config + Prettier (+ Tailwind class sorting); `lint` / `format` scripts
- [x] **[Claude]** Vitest + React Testing Library; one passing smoke test
- [x] **[Claude]** `.gitignore` (keep `.idea/` tracked; ignore `.claude/settings.local.json`, `CLAUDE.local.md`)
- [x] **[Claude]** AI files: `AGENTS.md`, `CLAUDE.md` (imports AGENTS.md), `.claude/settings.json`
- [x] **[You]** Review the scaffold, then first commit
- [x] **[Claude]** Upgrade Next / React to latest patch
- [x] **[You]** Create the GitHub remote
- [x] **[Both]** `sharp` builds stay disabled — revisit only if we use `next/image` optimization

## Done — Audio engine + mixer (Phases 2–3)

- [x] **[Claude]** Audio engine: AudioContext, channels, master gain, play/pause
- [x] **[Claude]** White / pink / brown noise AudioWorklet (level-matched, stereo)
- [x] **[Claude]** Tone source + per-channel pitch control in the engine (click-free ramps)
- [x] **[Claude]** Pitch control: log-scale slider, ±10-cent fine-tune, exact Hz field
- [x] **[Claude]** Unstyled mixer UI + saved last mix
- [x] **[You]** Review Phase 2 and 3 PRs
- [x] **[Both]** Noise pitch: a choice of band-pass or notch per noise sound
- [x] **[Claude]** Noise filter controls in the UI

## Now

- [x] **[You]** Choose the design: Loom 3 "Swatch" (decision 39). The prototypes stay at
      https://claude.ai/artifact/PkBdtVmvgsysYMq8oxdXH8 (private)
- [x] **[Claude]** Build it as version 1 (decisions 39 and 40, ADR 0008): also fits
      landscape and desktop; a mouse wheel moves the fine scale; a dimmed screen wakes on the
      first touch; a sound joins a playing mix slowly
- [x] **[Claude]** Credits in a detail part, more space (decision 41); QA of version 1, and its
      findings fixed
- [x] **[Claude]** Three designers with one new design each; prototypes on the same private page
- [x] **[Claude]** Build "One at a time" (decisions 42 and 43, ADR 0008)
- [x] **[You]** Look at the four designs: change first (decision 45). Pull request #40 is not
      merged and version 1 stays live
- [x] **[Claude]** New options: the bars of "Loom 2: Ribbon" over the night keeper's valley,
      without strands (decision 45)
- [x] **[You]** Choose one of the new options: all three, each as a theme (decision 47)
- [x] **[Claude]** Themes (ADR 0009), pull request #41, which replaces version 1 and pull request #40
  - [x] Theme machinery (ADR 0009) and shared controls for all three ways of the scale (ADR 0010)
  - [x] What the critics found in the controls: dead touches, double taps, words at rest
        (`e2e/touch.spec.js`)
  - [x] The scenes of Lantern, Water and Timber
  - [x] What the critics found in the pictures and by trying to break it (`e2e/screens.spec.js`)
  - [x] Browser tests that measure the finished pictures: contrast, brightness, size of the
        controls (`e2e/pictures.spec.js`)
- [x] **[You]** Say whether the themes go live: yes (decision 50)
- [ ] **[Claude]** Known limits of the themes, all small: in very large desktop windows Lantern is
      slightly over its drawing budget; the longest names are cut after two lines in narrow places;
      with many sounds the rows cover most of the picture
- [ ] **[Claude]** Small things from the last test: a long mix name is cut while it is saved; "Find my
      pitch" can be answered while nothing plays; the lines about the themes could be plainer
- [ ] **[Both]** Never tried with the themes: a real phone, a whole night, battery use, Firefox,
      Safari, a screen reader. (Tried in Chromium: an installed version 1 updates at the first
      opening, keeps its mix, and plays without the server)
- [x] **[Claude]** The lifting-finger fix (a slow drag lost up to 2%), live with the themes
- [x] **[Claude]** A fourth design, more daring (decision 44): "The night keeper"
- [x] **[Claude]** Full-width sliders with fine steps, dimmer theme (decision 32)
- [x] **[Claude]** Service worker never mixes two versions of the app; sounds have versioned addresses (ADR 0006)
- [x] **[Claude]** Protect saved mixes: several tabs, undo, backup and restore (decision 35)
- [x] **[Claude]** Errors, double taps, pitch finder and search in the dark (decision 36)
- [x] **[Claude]** Less scrolling: version 1 is one screen
- [x] **[Claude]** Sliders: hold still for finer steps, ignore the roll of a lifting finger (decision 32)
- [x] **[Claude]** Update dependencies; CI cancels superseded runs
- [ ] **[Claude]** Two tabs at once: the one used last overwrites the current mix of the other, and the maximum volume is not shared until a reload (low)
- [ ] **[Claude]** CI: pin actions to commit SHAs
- [ ] **[Both]** Ideas, not decided: quieter playback instead of a stop after the sleep timer; slow swelling of a sound's level; releasing the app to others

## Earlier

- [x] **[You]** Review the noise filter PR (`feat/noise-filter`)
- [x] **[Claude]** Left/right balance per sound and on the master (ADR 0002)
- [x] **[You]** Review the balance PR (`feat/balance`)
- [x] **[Both]** Synthesized crickets and rain (PR #5) didn't sound real: dropped in favour of recordings
- [x] **[Claude]** Buffer-loop playback for recorded sounds, credits section (ADR 0003)
- [x] **[Claude]** Shortlist Freesound recordings (CC0 / CC-BY): rain, crickets, water, fan
- [x] **[You]** Audition loops: keep all 24 for now
- [x] **[Claude]** 10 more crickets and night insects (16 in total)
- [x] **[Claude]** 3 crickets and cicadas with rising, sweeping chirps (`tools/sounds/sweep.py` finds them)
- [x] **[Claude]** "What Claude would listen to": 6 loops picked by Claude (stream, waves, fireplace, steam train, underwater lake, cat purr)
- [x] **[Claude]** `tools/sounds/grab.py`: bulk-download originals by category into a local library, best first in tranches
- [x] **[Claude]** Loops prepared from the original files and added to the catalog (`docs/sounds.md`)
- [x] **[Claude]** Smooth the join of every recorded loop while loading (ADR 0003)
- [x] **[Claude]** Band-pass / notch filter and pitch control on every recording
- [x] **[Claude]** Simple UI pass: on/off chips per category, controls only for sounds that are on, pinned Play bar, easier balance (‹ / › 10% steps, center snap)
- [ ] **[Both]** Tune relative loudness of the colors by ear (currently matched by RMS)
- [x] **[Claude]** Filter width: Narrow / Medium / Wide (Q 4 / 1 / 0.35). Band-pass still makes a sound quieter; raise its volume to match

## Later

- [x] **[Both]** Choose a visual theme (Phase 5): Pine night + moonrise logo (decision 27)
- [x] **[Claude]** Claude's corner: sleep timer with fade-out, saved mixes, notch other sounds at the tone's pitch (PLAN §7, decision 21)
- [x] **[Claude]** Claude's corner 2: lock-screen previous/next through saved mixes, gentle drift, Space to play/pause (PLAN §7, decision 24)
- [x] **[Claude]** Shape the drift: how far, how often, side to side, steady sounds (PLAN §7, decision 31)
- [x] **[Claude]** Share a mix between devices with a link (decision 26)
- [x] **[Claude]** Pitch shift for recordings, darker/brighter tone for every sound except the pure tone (ADR 0005)
- [x] **[Claude]** Frequency matching: guided "Find my pitch" on the Pure tone card (decision 25)
- [x] **[Claude]** Volume cap per device, output limiter, slow rise of the master volume (Phase 6, ADR 0007)
- [x] **[Claude]** Always-on hosting on hamhub with HTTPS via Tailscale Serve (PLAN §7, decision 18)
- [x] **[Claude]** CI: GitHub Actions runs `pnpm check` and `pnpm build` on every PR
- [x] **[Claude]** PWA manifest and home-screen icons (decision 27)
- [x] **[Claude]** Offline: service worker saves the app and every sound (decision 28, ADR 0006)
- [x] **[Claude]** Browse sounds: top picks per category on the main screen, "All sounds" sheet with search, stars (decision 29)
- [x] **[Claude]** Turn the downloaded library (112 originals) into loops: 50 added, 93 in total (decision 30)
- [x] **[Claude]** Playwright smoke tests (Phase 7): load, play noise + a loop, reload keeps settings, share link, offline; run in CI
- [ ] **[Claude]** Add `.claude/skills/` / `.claude/agents/` / `.mcp.json` once a workflow repeats (e.g. Playwright MCP for UI checks)

## End — Android testing

- [x] **[Claude]** Handle the OS suspending audio (phone call, other app): playback resumes by itself when the interruption ends
- [x] **[Claude]** Media Session lock-screen controls via a media-element output (ADR 0004)
