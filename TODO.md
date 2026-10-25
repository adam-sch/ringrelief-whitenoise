# TODO

Running task list. See [`docs/PLAN.md`](docs/PLAN.md) for context.
Owner tags: **[You]** = Adam · **[Claude]** = Claude Code · **[Both]** = needs discussion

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

## Next — Audio engine + mixer (Phases 2–3)

- [x] **[You]** Review the Phase 2 PR (`feat/audio-engine`)
- [x] **[You]** Restart your dev server after the Next upgrade
- [ ] **[You]** Review the Phase 3 PR (`feat/mixer-ui`). Use `pnpm dev`, not `npm run start` (that serves the last production build and won't show changes)

- [x] **[Claude]** Audio engine: AudioContext, channels, master gain, play/pause
- [x] **[Claude]** White / pink / brown noise AudioWorklet (level-matched, stereo)
- [x] **[Claude]** Tone source + per-channel pitch control in the engine (click-free ramps)
- [x] **[Claude]** Pitch control: log-scale slider, ±10-cent fine-tune, exact Hz field
- [ ] **[Both]** Decide what "pitch" means for noise after trying the tone: band-pass, notch, or a choice (engine supports all three)
- [ ] **[Claude]** Noise filter controls in the UI, once decided
- [ ] **[Both]** Tune relative loudness of the colors by ear (currently matched by RMS)
- [x] **[Claude]** Unstyled mixer UI + saved last mix
- [ ] **[You]** Try it on your Android phone (same Wi-Fi: `pnpm dev --hostname 0.0.0.0`, then open `http://<mac-ip>:3000`)
- [ ] **[You]** Check that playback continues on Android with the screen off
- [ ] **[Claude]** Handle the OS suspending audio (phone call, other app): UI currently still shows "Pause"; pairs with Media Session (Phase 7)

## Later

- [ ] **[You]** Source high-quality, varied sound recordings, and check each file's license (Phase 4)
- [ ] **[Claude]** Buffer-loop playback for recorded sounds (Phase 4)
- [ ] **[Both]** Choose a visual theme (Phase 5)
- [ ] **[Both]** Frequency-matching flow, presets, sleep timer, volume cap (Phase 6)
- [ ] **[You]** Pick hosting: link a Vercel account and/or set up the Mac server (Phase 7)
- [ ] **[Claude]** PWA manifest, CI, Playwright smoke tests (Phase 7)
- [ ] **[Claude]** Add `.claude/skills/` / `.claude/agents/` / `.mcp.json` once a workflow repeats (e.g. Playwright MCP for UI checks)
