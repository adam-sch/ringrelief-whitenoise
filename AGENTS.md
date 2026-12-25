<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# ringrelief

Personal tinnitus sound mixer: layer generated sounds, set per-sound volume, and tune
pitch to match ear ringing. Primary target is Chrome on Android; desktop Chrome/Firefox
and macOS browsers are secondary. iOS is out of scope.

## Where the notes are

| What                                          | Where                                                |
| --------------------------------------------- | ---------------------------------------------------- |
| State: what is done, half done, next, waiting | `TODO.md`                                            |
| Product decisions                             | `docs/PLAN.md` §7                                    |
| Technical decisions                           | `docs/decisions/` (short ADRs)                       |
| How each loop was made                        | `docs/sounds.md`; the scripts are in `tools/sounds/` |

Update the state at the end of work, record each decision with its reason and what was
rejected, and never leave either only in a chat.

## Commands

- `pnpm dev` — dev server
- `pnpm check` — lint + format check + tests; run before calling work done
- `pnpm e2e` — production build + Playwright smoke tests in `e2e/` (Pixel 7 emulation).
  First time: `pnpm exec playwright install --only-shell chromium`. `E2E_SKIP_BUILD=1`
  reuses the last build; add `--trace on` to debug a failure
- `pnpm build` — production build
- `pnpm format` — apply Prettier
- `pnpm versions` — after changing a file in `public/sounds/` or `public/worklets/`:
  updates the content hashes in their addresses (a test fails until it has run)

## Conventions

- **JavaScript only — no TypeScript.** Use JSDoc on exported functions and non-obvious
  data shapes.
- File extensions: `.jsx` for any file containing JSX (components, routes, their tests);
  `.js` for plain logic. Vitest/Vite will not parse JSX in `.js` files.
- **pnpm only.** Never use npm or yarn commands or create their lockfiles.
- Next.js App Router under `src/app`. Import from `src` via the `@/` alias.
- React Compiler is enabled: don't add `useMemo` / `useCallback` / `memo` for
  performance unless profiling shows a need.
- Server Components by default; add `"use client"` only to components that need state,
  effects, or browser APIs (all audio UI will).
- `src/lib/audio/` is the audio engine: plain JavaScript, **no React imports**. React
  reaches it only through the mixer hook. Its unit tests use the fakes in
  `src/lib/audio/testing/` because jsdom has no Web Audio.
- The noise AudioWorklet lives in `public/worklets/` and must stay self-contained (it
  can't import from `src/`). See `docs/decisions/0001-noise-worklet-in-public.md`.
- Record significant technical decisions as short ADRs in `docs/decisions/`.
- Tailwind v4, configured in `src/app/globals.css` (`@theme`). No `tailwind.config.js`.
  Each part of the screen has its own file in `src/app/styles/`; colors come from the themes
  only (`src/themes/README.md`, ADR 0009). The app is used in the dark while falling
  asleep: nothing bright, no flashes, slow transitions, sliders the full screen width.
- Tests are colocated as `*.test.js` / `*.test.jsx` (Vitest + React Testing Library). Query by role/label,
  not by class or test id.

## Rules

- **No fabricated content.** Don't invent copy, sound descriptions, sample data, or audio
  assets. Use only real, provided content; leave a clear gap or ask.
- Don't add dependencies without a stated reason; prefer platform APIs (Web Audio,
  Media Session).
- Audio parameter changes must ramp (`setTargetAtTime` etc.) — never set `.value`
  directly on a playing node (causes clicks).

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
