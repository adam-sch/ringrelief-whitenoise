# Sound tools

Offline scripts that find, screen, and prepare the recorded loops in `public/sounds/`.
They are not part of the app and are not run by `pnpm` scripts. See ADR 0003 for the
approach and `docs/sounds.md` for how each shipped loop was made.

Python 3 with `numpy` and `scipy`, plus an `ffmpeg` build with `libopus`. Run Python with
`-I` when working on downloaded files.

1. **Search**: `FS_KEY=<Freesound API key> python3 -I search.py candidates.json "crickets night" ...`
   lists CC0 / CC-BY, stereo, lossless recordings, minus ones that mention unwanted events.
   `--exclude` skips ids already in the catalog.
2. **Screen**: download each candidate's HQ preview (`previews["preview-hq-ogg"]` in the
   search results) as `<id>.ogg`, then `python3 -I analyze.py ffmpeg analysis.json *.ogg`.
   See the script's docstring for what each measure means.
   To look for a particular chirp shape, `python3 -I sweep.py ffmpeg sweep.json *.ogg` scores
   repeated chirps that rise in pitch (low to high), as wanted for the sweeping crickets.
3. **Prepare**: download the original (Freesound OAuth2 with PKCE; the token endpoint
   needs the client id, the API key as client secret, the code, and the PKCE verifier),
   then `python3 -I prepare_loop.py ffmpeg <original> <best_start> 60 public/sounds/<slug>.ogg`.
   Add `--align` for rhythmic sounds (heartbeats, purring).
4. Add the sound to `src/data/sounds.js` with its credit, and a row to `docs/sounds.md`.
   Then run `pnpm versions`, also after replacing or removing a file.

**Library**: `python3 -I grab.py <library-dir> --per-category 9 --tranches 3` searches
every category listed in the script and downloads the originals (with an OAuth token in
`~/.config/freesound/token.json`) to `<library-dir>/<category>/<id>.<type>`, best first, a
tranche at a time. Credits metadata goes to `<library-dir>/index.json`. Re-running resumes.
The library is raw material: screen a file with `analyze.py`, then continue at step 3.
