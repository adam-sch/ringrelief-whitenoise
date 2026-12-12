"""Screen candidate recordings for use as masking loops.

Usage: analyze.py FFMPEG OUT.json FILE...

Each FILE is named <freesound id>.<ext>. Results are merged into OUT.json, so the
script can be rerun as more files arrive. For each file (first 10 minutes):

- events_per_min: 100 ms blocks more than 9 dB above the running 5 s median loudness
  (thumps, cars, drips, bird calls). Crickets chirp by nature, so compare them with
  each other.
- swing_db: spread (p95 - p5) of 1 s loudness. Waves swing by nature; rain and fans
  should not.
- rumble: share of energy below 60 Hz (wind buffeting, handling, traffic).
- tonal_db / tonal_hz: strongest narrow spectral peak above its local floor (mains
  hum, whine, a single loud insect).
- corr: inter-channel correlation (1 = mono, about 0 = wide).
- centroid_hz: spectral centroid above 60 Hz (bright or dark).
- level_dbfs: overall level. Very quiet files need so much gain that hiss comes up too.
- best_start: start of the calmest 90 s window (fewest events, then least spread).
"""

import json
import os
import subprocess
import sys

import numpy as np
from scipy.ndimage import median_filter
from scipy.signal import welch

SR = 32000
MAX_S = 600
WIN_S = 90


def decode(ffmpeg, path):
    raw = subprocess.run(
        [ffmpeg, "-v", "error", "-t", str(MAX_S), "-i", path,
         "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)


def db(x):
    return 10 * np.log10(np.maximum(x, 1e-12))


def analyze(x):
    mono = x.mean(axis=1)
    blk = SR // 10
    n = len(mono) // blk
    e = db((mono[: n * blk].reshape(n, blk) ** 2).mean(axis=1))
    med = median_filter(e, size=51, mode="nearest")
    ev = (e - med) > 9
    onsets = np.flatnonzero(ev & ~np.r_[False, ev[:-1]])

    sec = n // 10
    e1 = db((mono[: sec * SR].reshape(sec, SR) ** 2).mean(axis=1))

    f, p = welch(mono, fs=SR, nperseg=8192)
    audible = f >= 60
    band = (f > 40) & (f < 12000)
    lp = db(p[band])
    peak = lp - median_filter(lp, size=61, mode="nearest")

    l, r = x[:, 0], x[:, 1]
    corr = float(np.corrcoef(l, r)[0, 1]) if l.std() > 0 and r.std() > 0 else 1.0

    best = None
    wb = WIN_S * 10
    for start in range(0, max(1, n - wb + 1), 50):
        seg_ev = ev[start : start + wb]
        k = int((seg_ev & ~np.r_[False, seg_ev[:-1]]).sum())
        seg_e = e[start : start + wb]
        key = (k, float(np.percentile(seg_e, 95) - np.percentile(seg_e, 5)))
        if best is None or key < best[0]:
            best = (key, start / 10)

    return {
        "events_per_min": round(len(onsets) / (n / 600), 2),
        "swing_db": round(float(np.percentile(e1, 95) - np.percentile(e1, 5)), 1),
        "rumble": round(float(p[f < 60].sum() / p.sum()), 3),
        "tonal_db": round(float(peak.max()), 1),
        "tonal_hz": round(float(f[band][np.argmax(peak)])),
        "corr": round(corr, 2),
        "centroid_hz": round(float((f[audible] * p[audible]).sum() / p[audible].sum())),
        "level_dbfs": round(float(db((mono**2).mean())), 1),
        "best_start": best[1],
        "best_events": best[0][0],
        "best_spread_db": round(best[0][1], 1),
        "analyzed_s": round(len(mono) / SR),
    }


def main():
    ffmpeg, out, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    results = json.load(open(out)) if os.path.exists(out) else {}
    for path in files:
        sid = os.path.basename(path).split(".")[0]
        if sid in results and "error" not in results[sid]:
            continue
        try:
            results[sid] = analyze(decode(ffmpeg, path))
        except Exception as exc:  # noqa: BLE001 - record and continue with the rest
            results[sid] = {"error": str(exc)[:200]}
        print(sid, results[sid], file=sys.stderr, flush=True)
        json.dump(results, open(out, "w"), indent=1)


if __name__ == "__main__":
    main()
