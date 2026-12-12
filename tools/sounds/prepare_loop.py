"""Turn a recording into a seamless, level-matched Ogg Opus loop.

Usage: prepare_loop.py FFMPEG IN START LENGTH OUT.ogg [--fade 4] [--bitrate 128k]

- Takes LENGTH + FADE seconds from START.
- Crossfades the extra FADE seconds (the audio just after the loop's end) over the loop's
  first FADE seconds with an equal-power curve. The result's last sample flows straight
  into its first, so looping it sample-accurately leaves no seam. Equal-power suits
  uncorrelated, noise-like material: the level stays constant through the fade.
- High-passes at 25 Hz (DC and sub-audible rumble waste headroom).
- Scales to about -14 dBFS RMS, the level of the generated noise colors. Transient peaks
  (single raindrops close to the mic) are held under -1 dBFS by a lookahead limiter that
  may reduce them by at most MAX_LIMIT_DB; beyond that the whole sound sits lower.
- Encodes 48 kHz stereo Opus. Opus in Ogg carries its pre-skip, so browsers decode it
  without the padding that breaks gapless loops in MP3/AAC.
"""

import argparse
import subprocess

import numpy as np
from scipy.signal import butter, sosfiltfilt

SR = 48000
TARGET_RMS_DB = -14.0
PEAK_CEILING_DB = -1.0
MAX_LIMIT_DB = 8.0
BLOCK = 48  # 1 ms gain-control resolution
LOOKAHEAD_BLOCKS = 5
RELEASE_S = 0.08


def limit(y, ceiling):
    """Lookahead peak limiter. The loop is processed as a circle so the seam stays clean."""
    nb = len(y) // BLOCK
    peaks = np.abs(y[: nb * BLOCK]).reshape(nb, BLOCK, 2).max(axis=(1, 2))
    need = np.minimum(1.0, ceiling / np.maximum(peaks, 1e-9))
    # Attack ahead of each peak: the gain must already be down LOOKAHEAD blocks before it.
    wrapped = np.r_[need, need[:LOOKAHEAD_BLOCKS]]
    ahead = np.array([wrapped[i : i + nb] for i in range(LOOKAHEAD_BLOCKS + 1)]).min(axis=0)
    # Release: recover exponentially. Two passes round the circle settle the wrap-around.
    k = np.exp(-BLOCK / (SR * RELEASE_S))
    g = np.empty(nb)
    prev = ahead[-1]
    for _ in range(2):
        for i in range(nb):
            prev = min(ahead[i], k * prev + (1 - k) * 1.0)
            g[i] = prev
    gs = np.interp(np.arange(len(y)) / BLOCK, np.arange(nb) + 0.5, g, period=nb)
    return y * gs[:, None], 20 * np.log10(g.min())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ffmpeg")
    ap.add_argument("src")
    ap.add_argument("start", type=float)
    ap.add_argument("length", type=float)
    ap.add_argument("out")
    ap.add_argument("--fade", type=float, default=4.0)
    ap.add_argument("--bitrate", default="128k")
    args = ap.parse_args()

    raw = subprocess.run(
        [args.ffmpeg, "-v", "error", "-ss", str(args.start),
         "-t", str(args.length + args.fade + 0.5), "-i", args.src,
         "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True, check=True,
    ).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    n = int(round(args.length * SR))
    f = int(round(args.fade * SR))
    if len(x) < n + f:
        raise SystemExit(f"source too short: {len(x) / SR:.1f}s < {(n + f) / SR:.1f}s")

    x = sosfiltfilt(butter(2, 25, "highpass", fs=SR, output="sos"), x, axis=0)

    loop = x[:n].copy()
    tail = x[n : n + f]
    t = (np.arange(f) + 0.5) / f
    fade_in = np.sin(t * np.pi / 2)[:, None]
    fade_out = np.cos(t * np.pi / 2)[:, None]
    # loop[-1] was followed by x[n] in the recording; the new loop[0] begins mostly with x[n].
    loop[:f] = tail * fade_out + loop[:f] * fade_in

    rms_db = 10 * np.log10((loop**2).mean())
    peak_db = 20 * np.log10(np.abs(loop).max())
    ceiling = 10 ** (PEAK_CEILING_DB / 20)
    gain_db = min(TARGET_RMS_DB - rms_db, PEAK_CEILING_DB - peak_db + MAX_LIMIT_DB)
    loop *= 10 ** (gain_db / 20)
    loop, reduction_db = limit(loop, ceiling)
    loop = np.clip(loop, -ceiling, ceiling)  # inter-block residue only; normally a no-op

    subprocess.run(
        [args.ffmpeg, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2",
         "-i", "-", "-c:a", "libopus", "-b:a", args.bitrate, "-application", "audio",
         "-map_metadata", "-1", args.out],
        input=loop.astype(np.float32).tobytes(), check=True,
    )
    final_rms = 10 * np.log10((loop**2).mean())
    print(
        f"{args.out}: {args.length:.0f}s, rms {final_rms:.1f} dBFS, "
        f"gain {gain_db:+.1f} dB, max limiting {-reduction_db:.1f} dB"
    )


if __name__ == "__main__":
    main()
