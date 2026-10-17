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
- [ ] **[You]** Create the GitHub remote
- [x] **[Both]** `sharp` builds stay disabled — revisit only if we use `next/image` optimization

## Next — Audio engine + mixer (Phases 2–3)

- [ ] **[Claude]** Audio engine: AudioContext, channels, master gain, play/pause
- [ ] **[Claude]** White / pink / brown noise AudioWorklet
- [ ] **[Claude]** Tone source + per-channel pitch control (log-scale, fine-tune, click-free)
- [ ] **[Both]** Decide what "pitch" means for noise: band-pass, notch, or a choice
- [ ] **[Claude]** Unstyled mixer UI + saved last mix
- [ ] **[You]** Check that playback continues on Android with the screen off

## Later

- [ ] **[You]** Source high-quality, varied sound recordings, and check each file's license (Phase 4)
- [ ] **[Claude]** Buffer-loop playback for recorded sounds (Phase 4)
- [ ] **[Both]** Choose a visual theme (Phase 5)
- [ ] **[Both]** Frequency-matching flow, presets, sleep timer, volume cap (Phase 6)
- [ ] **[You]** Pick hosting: link a Vercel account and/or set up the Mac server (Phase 7)
- [ ] **[Claude]** PWA manifest, CI, Playwright smoke tests (Phase 7)
- [ ] **[Claude]** Add `.claude/skills/` / `.claude/agents/` / `.mcp.json` once a workflow repeats (e.g. Playwright MCP for UI checks)
