"""Shared input encoding for training and inference (one code path, no train/serve skew)."""

from __future__ import annotations

import math

import numpy as np
import torch

from .audio import N_AUDIO_FEATURES, quality_signals
from .features import context_vector, detect_language, reliability_inputs, text_signals, token_ids
from .labels import READINESS


def encode(text: str, asr_confidence, audio_feat, context: dict, vocab: set, audio_mean, audio_std) -> dict:
    sig = text_signals(text, asr_confidence, vocab)
    lid = detect_language(text)
    aq = quality_signals(audio_feat) if audio_feat is not None else None
    audio = np.zeros(N_AUDIO_FEATURES, dtype=np.float32) if audio_feat is None else ((audio_feat - audio_mean) / audio_std).astype(np.float32)
    return {
        "tokens": token_ids(text),
        "audio": np.clip(audio, -6, 6),
        "audio_present": float(audio_feat is not None),
        "ctx": context_vector(context, sig),
        "r_in": reliability_inputs(aq, sig, lid, context),
        "signals": sig,
        "language": lid,
        "audio_quality": aq,
    }


def collate(items: list[dict]):
    tokens, offsets, pos = [], [], 0
    for it in items:
        offsets.append(pos)
        tokens.extend(it["tokens"])
        pos += len(it["tokens"])
    return (
        torch.tensor(tokens, dtype=torch.long),
        torch.tensor(offsets, dtype=torch.long),
        torch.tensor(np.stack([it["audio"] for it in items])),
        torch.tensor([it["audio_present"] for it in items], dtype=torch.float32),
        torch.tensor(np.stack([it["ctx"] for it in items])),
        torch.tensor(np.stack([it["r_in"] for it in items])),
    )


def uncertainty(readiness_probs: np.ndarray, text_reliability: float) -> float:
    """Normalised entropy of the calibrated readiness distribution, raised when the transcript is unreliable."""
    p = np.clip(readiness_probs, 1e-9, 1)
    h = float(-(p * np.log(p)).sum() / math.log(len(READINESS)))
    return float(min(1.0, 0.7 * h + 0.3 * (1 - text_reliability)))


REVIEW_THRESHOLD = 0.45
