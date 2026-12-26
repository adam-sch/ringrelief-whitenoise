# 0006 — Keep the app and every sound on the device with a service worker

- **Status:** Accepted
- **Date:** 2026-12-12, revised 2026-12-23

## Context

The app is served from a home server reachable only over a private network. Without a
copy on the phone, it can't open, and can't start a sound it hasn't loaded yet, when that
network is unavailable. The sounds are 43 loops, about 39 MB in all.

## Decision

- A hand-written service worker, `public/sw.js`, self-contained like the noise worklet.
  No library: the app is one page with a fixed list of files.
- The page drives it, in production only (`src/features/offline/`). It asks which files
  are missing, has them saved three at a time, and then asks the worker to **adopt** its
  build. Each message is answered on its own port, so either side can be stopped and the
  work picked up later: when the connection returns, when the app becomes visible, or
  when a new worker takes over.
- **The page that opens offline is only replaced when everything it needs is saved.** A
  newer page from the server is shown at once but kept aside. It is adopted when a page
  running that same build reports all its files saved. The build is recognized by the
  script names in the HTML, which carry content hashes. So a deploy that is interrupted
  halfway leaves the old build working offline.
- Adopting a build also removes build output and sounds it doesn't use, unless a newer
  page is waiting.
- Page loads go to the network first. The saved page answers when the server can't be
  reached, returns anything but 200, or takes over 4 s.
- Build output, sounds and the worklet are served from the saved copy first. Sounds and
  the worklet have their content hash in the address (`?v=`, from
  `src/data/file-versions.json`, written by `pnpm versions` and checked by a test).
- The copy counts as ready only when this build and every sound are saved. The app doesn't show
  it: since 2026-12-25 that is taken for granted (decision 53); the browser tests read it from
  `data-offline` on the root element.
- Where the browser says that the connection is metered (`navigator.connection`: cellular, or
  data saver), only the app itself is saved, so it opens offline with the sounds it makes itself;
  the recordings wait for another connection. Added 2026-12-25 (decision 51).
- The page asks for persistent storage, so the browser keeps the files when space runs
  low.

## Consequences

- After one visit online, the app opens and plays every sound with no connection.
- The first visit downloads every loop (39 MB when this was written, about 83 MB with the
  93 loops of decision 30), which matters on a metered connection.
- A replaced sound reaches every device without renaming the file. `pnpm versions` has to
  run after changing a file in `public/sounds/` or `public/worklets/`; the test fails
  until it has.
- A file saved under an older address is reused if its content still matches the hash, so
  introducing the addresses did not make devices download the sounds again.
- `CACHE_NAME` in `sw.js` should not change: a new name would throw away the saved copy
  before the new one is complete.
- Two tabs on different builds are safe: the older one can't adopt or remove files of the
  newer one.
