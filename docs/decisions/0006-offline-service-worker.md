# 0006 — Keep the app and every sound on the device with a service worker

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

The app is served from a home server reachable only over a private network. Without a
copy on the phone, it can't open, and can't start a sound it hasn't loaded yet, when that
network is unavailable. The sounds are 43 loops, about 39 MB in all.

## Decision

- A hand-written service worker, `public/sw.js`, self-contained like the noise worklet.
  No library: the app is one page with a fixed list of files.
- The page registers it in production only (`src/features/offline/`), then posts two
  lists: the app files (the page, the worklet, the manifest and icons, and the build
  output the page has already loaded) and every sound. The worker downloads whatever is
  missing, three files at a time, and posts progress back. The header shows it.
- Every page load posts the lists again, so a download cut short finishes the next time
  the app opens online. Files already saved are skipped.
- Page loads and other unversioned files go to the network first, falling back to the
  saved copy if the network fails or takes over 4 s. A deploy therefore shows up as soon
  as the server is reachable.
- Build output under `/_next/static/` (content-hashed names) and sounds under `/sounds/`
  are served from the saved copy first.
- The page asks for persistent storage, so the browser keeps the files when space runs
  low.

## Consequences

- After one visit online, the app opens and plays every sound with no connection.
- The first visit downloads every loop (39 MB when this was written, about 80 MB with the
  93 loops of decision 30), which matters on a metered connection.
- A sound replaced under the same file name stays stale on devices that saved it. Give
  the new file a new name, or bump `CACHE_NAME` in `sw.js` to drop every saved file.
- Build output from earlier deploys stays in the cache. It is small, and bumping
  `CACHE_NAME` clears it.
