"""Find insect recordings whose chirps sweep upward in pitch, again and again.

Usage: sweep.py FFMPEG OUT.json FILE...

Each FILE is named <freesound id>.<ext>; results merge into OUT.json. For each file
(first 90 s), in the 1.5-14 kHz band:

1. A spectrogram (10 ms hop) gives each frame's loudest frequency and band level.
2. Chirps are runs of frames at least 6 dB above the band's median level, 40 ms to 2 s
   long.
3. Each chirp's peak-frequency track is fitted with a line. A chirp "rises" when the
   fitted pitch climbs at least 12% from its start to its end.

Reported: chirps_per_min, rising_share (rising chirps / all chirps), median start and
end frequency of the rising chirps, regularity (1 - coefficient of variation of the
gaps between rising chirps; 1 is metronomic), and sweep_score, which favours many,
regular, mostly-rising chirps.
"""

import json
import os
import subprocess
import sys

import numpy as np
from scipy.ndimage import median_filter
from scipy.signal import stft

SR = 32000
MAX_S = 90
HOP_S = 0.01
LO, HI = 1500, 14000


def decode(ffmpeg, path):
    raw = subprocess.run(
        [ffmpeg, "-v", "error", "-t", str(MAX_S), "-i", path,
         "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def analyze(x):
    hop = int(SR * HOP_S)
    f, _t, z = stft(x, fs=SR, nperseg=1024, noverlap=1024 - hop)
    band = (f >= LO) & (f <= HI)
    p = np.abs(z[band]) ** 2
    fb = f[band]
    # Smooth across frequency a little so one noisy bin doesn't win the argmax.
    p = median_filter(p, size=(3, 1))
    level = 10 * np.log10(p.sum(axis=0) + 1e-12)
    peak_f = fb[np.argmax(p, axis=0)]

    loud = level > np.median(level) + 6
    chirps = []
    i = 0
    n = len(loud)
    while i < n:
        if loud[i]:
            j = i
            while j < n and loud[j]:
                j += 1
            if 4 <= j - i <= 200:
                chirps.append((i, j))
            i = j
        else:
            i += 1

    rising = []
    for a, b in chirps:
        tr = peak_f[a:b]
        k = np.arange(len(tr))
        slope, icpt = np.polyfit(k, tr, 1)
        start, end = icpt, icpt + slope * (len(tr) - 1)
        if start > 0 and end / start >= 1.12:
            rising.append((a, start, end))

    minutes = len(x) / SR / 60
    result = {
        "chirps_per_min": round(len(chirps) / minutes, 1),
        "rising_share": round(len(rising) / len(chirps), 2) if chirps else 0.0,
        "rising_per_min": round(len(rising) / minutes, 1),
    }
    if len(rising) >= 3:
        onsets = np.array([r[0] for r in rising]) * HOP_S
        gaps = np.diff(onsets)
        regularity = max(0.0, 1 - gaps.std() / gaps.mean())
        result.update(
            start_hz=round(float(np.median([r[1] for r in rising]))),
            end_hz=round(float(np.median([r[2] for r in rising]))),
            regularity=round(float(regularity), 2),
        )
    else:
        result.update(start_hz=None, end_hz=None, regularity=0.0)
    rate = min(result["rising_per_min"], 120) / 120
    result["sweep_score"] = round(result["rising_share"] * rate * (0.5 + result["regularity"]), 3)
    return result


def main():
    ffmpeg, out, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    results = json.load(open(out)) if os.path.exists(out) else {}
    for path in files:
        sid = os.path.basename(path).split(".")[0]
        if sid in results:
            continue
        try:
            results[sid] = analyze(decode(ffmpeg, path))
        except Exception as exc:  # noqa: BLE001 - record and continue with the rest
            results[sid] = {"error": str(exc)[:200], "sweep_score": 0}
        json.dump(results, open(out, "w"), indent=1)


if __name__ == "__main__":
    main()
