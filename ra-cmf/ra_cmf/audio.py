"""
Audio branch inputs: acoustic features and quality (reliability) signals computed
from the real waveform with numpy. Audio is decoded with ffmpeg (16 kHz mono).

The audio branch of this prototype carries *signal quality* information
(noise, clipping, speech activity, band-limiting, pauses). It is not trained
to read meaning from voice, and the model never infers emotions or psychology
from it.
"""

from __future__ import annotations

import subprocess

import numpy as np

SR = 16_000
FRAME = 400  # 25 ms
HOP = 160  # 10 ms
FEATURE_NAMES = [
    "log_duration",
    "rms_db_mean",
    "rms_db_std",
    "noise_floor_db",
    "speech_level_db",
    "snr_est_db",
    "speech_ratio",
    "clipping_ratio",
    "zcr_mean",
    "zcr_std",
    "centroid_mean",
    "centroid_std",
    "flatness_mean",
    "high_band_ratio",
    "pauses_per_min",
    "mean_pause_s",
]
N_AUDIO_FEATURES = len(FEATURE_NAMES)


def decode(path: str, max_seconds: int = 900, timeout: int = 60) -> np.ndarray:
    """Decode any ffmpeg-readable file to float32 mono 16 kHz (first max_seconds)."""
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-t", str(max_seconds), "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    out = subprocess.run(cmd, capture_output=True, timeout=timeout, check=True).stdout
    return np.frombuffer(out, dtype=np.float32).copy()


def _frames(x: np.ndarray) -> np.ndarray:
    if len(x) < FRAME:
        x = np.pad(x, (0, FRAME - len(x)))
    n = 1 + (len(x) - FRAME) // HOP
    idx = np.arange(FRAME)[None, :] + HOP * np.arange(n)[:, None]
    return x[idx]


def features(x: np.ndarray) -> np.ndarray:
    """16 acoustic / quality features of a waveform."""
    x = x.astype(np.float32)
    frames = _frames(x)
    rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-10)
    db = 20 * np.log10(rms + 1e-8)
    noise = float(np.percentile(db, 10))
    speech = float(np.percentile(db, 90))
    active = db > noise + 0.5 * (speech - noise)
    zcr = np.mean(np.abs(np.diff(np.sign(frames), axis=1)) > 0, axis=1)

    # Spectral features on (at most) 1500 evenly spaced frames, for speed.
    step = max(1, len(frames) // 1500)
    sub = frames[::step] * np.hanning(FRAME)[None, :]
    spec = np.abs(np.fft.rfft(sub, axis=1)) + 1e-9
    freqs = np.fft.rfftfreq(FRAME, 1 / SR)
    centroid = (spec * freqs).sum(1) / spec.sum(1)
    flatness = np.exp(np.mean(np.log(spec), axis=1)) / np.mean(spec, axis=1)
    high = spec[:, freqs > 3400].sum(1) / spec.sum(1)

    # Pauses: runs of >= 30 inactive frames (300 ms).
    pauses, run = [], 0
    for a in active:
        if not a:
            run += 1
        else:
            if run >= 30:
                pauses.append(run * HOP / SR)
            run = 0
    duration = len(x) / SR
    return np.array(
        [
            np.log1p(duration),
            float(db.mean()),
            float(db.std()),
            noise,
            speech,
            speech - noise,
            float(active.mean()),
            float(np.mean(np.abs(x) > 0.99)),
            float(zcr.mean()),
            float(zcr.std()),
            float(centroid.mean() / 1000),
            float(centroid.std() / 1000),
            float(flatness.mean()),
            float(high.mean()),
            len(pauses) / max(duration / 60, 1e-3),
            float(np.mean(pauses)) if pauses else 0.0,
        ],
        dtype=np.float32,
    )


def quality_signals(feat: np.ndarray) -> dict:
    """Human-readable audio-quality signals used as reliability inputs."""
    f = dict(zip(FEATURE_NAMES, feat.tolist()))
    return {"snr_db": f["snr_est_db"], "clipping": f["clipping_ratio"], "speech_ratio": f["speech_ratio"], "duration_s": float(np.expm1(f["log_duration"]))}


# ---------------------------------------------------------------- augmentation for training


def _band_limit(x: np.ndarray) -> np.ndarray:
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1 / SR)
    spec[(freqs < 300) | (freqs > 3400)] = 0
    return np.fft.irfft(spec, n=len(x)).astype(np.float32)


def _pink(n: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n)
    spec = np.fft.rfft(white)
    spec /= np.sqrt(np.arange(1, len(spec) + 1))
    return np.fft.irfft(spec, n=n).astype(np.float32)


def augmented_bank(sources: list[np.ndarray], n: int, seed: int = 0):
    """
    Feature vectors from random crops of real recordings with injected noise,
    band-limiting and clipping. Returns (features[n, F], reliability[n]) where
    reliability is derived from the injected degradation (known by construction).
    """
    rng = np.random.default_rng(seed)
    feats, rel = [], []
    for _ in range(n):
        src = sources[rng.integers(len(sources))]
        length = int(min(len(src), rng.uniform(8, 120) * SR))
        start = int(rng.integers(0, max(1, len(src) - length)))
        x = src[start : start + length].copy()
        x /= np.max(np.abs(x)) + 1e-6
        x *= rng.uniform(0.2, 0.9)
        snr = 40.0
        if rng.random() < 0.8:
            snr = float(rng.uniform(-5, 30))
            kind = rng.integers(3)
            if kind == 0:
                noise = rng.standard_normal(len(x)).astype(np.float32)
            elif kind == 1:
                noise = _pink(len(x), rng)
            else:  # babble: other speech mixed in
                other = sources[rng.integers(len(sources))]
                off = int(rng.integers(0, max(1, len(other) - len(x))))
                noise = np.resize(other[off : off + len(x)], len(x)).astype(np.float32)
            p_sig = np.mean(x**2) + 1e-10
            p_noise = np.mean(noise**2) + 1e-10
            x = x + noise * np.sqrt(p_sig / (p_noise * 10 ** (snr / 10)))
        if rng.random() < 0.5:
            x = _band_limit(x)
        clip = 0.0
        if rng.random() < 0.15:
            x = np.clip(x * rng.uniform(2, 6), -1, 1)
        clip = float(np.mean(np.abs(x) > 0.99))
        f = features(x)
        r = 1 / (1 + np.exp(-(snr - 8) / 4)) * (1 - min(1.0, clip * 20))
        feats.append(f)
        rel.append(r)
    return np.stack(feats), np.array(rel, dtype=np.float32)
