"""
RA-CMF: Reliability-Aware Contextual Multimodal Fusion (PyTorch prototype).

    A' = f_a(audio features)          T' = f_t(hashed sub-word bag)      C' = f_c(context)
    r  = sigmoid(g_r(R))              reliability per modality: audio, text, context, language-ID
    α  = softmax(g(A', T', C', r))    (missing modalities are masked out)
    H  = α_a·A' + α_t·T' + α_c·C'
    heads(H, r) -> intent, objections, engagement cues, readiness (+ score)

Variants (for the experiment plan): ra_cmf, text_only, audio_only,
concat_fusion (conventional multimodal fusion, no reliability, no gating),
no_reliability, no_context.
"""

from __future__ import annotations

import torch
from torch import nn

from .features import BUCKETS
from .labels import ENGAGEMENT_CUES, INTENTS, OBJECTIONS, READINESS

VARIANTS = ["ra_cmf", "text_only", "audio_only", "concat_fusion", "no_reliability", "no_context"]


def mlp(i, h, o, p=0.1):
    return nn.Sequential(nn.Linear(i, h), nn.GELU(), nn.Dropout(p), nn.Linear(h, o))


class RACMF(nn.Module):
    def __init__(self, n_audio: int, n_ctx: int, n_r: int, d: int = 64, emb: int = 48, variant: str = "ra_cmf"):
        super().__init__()
        assert variant in VARIANTS
        self.variant = variant
        self.uses_reliability = variant in ("ra_cmf", "no_context")
        self.text_bag = nn.EmbeddingBag(BUCKETS, emb, mode="mean")
        self.text_proj = mlp(emb, d, d)
        self.audio_enc = mlp(n_audio, d, d)
        self.ctx_enc = mlp(n_ctx, d, d)
        self.rel = mlp(n_r, 32, 4, p=0.0)  # -> audio, text, context, language_id
        gate_in = 3 * d + (4 if self.uses_reliability else 0)
        self.gate = mlp(gate_in, 32, 3, p=0.0)
        self.concat = mlp(3 * d, d, d)
        head_in = d + (4 if self.uses_reliability else 0)
        self.trunk = nn.Sequential(nn.LayerNorm(head_in), nn.Linear(head_in, d), nn.GELU(), nn.Dropout(0.1))
        self.intent = nn.Linear(d, len(INTENTS))
        self.objections = nn.Linear(d, len(OBJECTIONS))
        self.cues = nn.Linear(d, len(ENGAGEMENT_CUES))
        self.readiness = nn.Linear(d, len(READINESS))
        self.score = nn.Linear(d, 1)

    def forward(self, tokens, offsets, audio, audio_present, ctx, r_in):
        B = ctx.shape[0]
        T = self.text_proj(self.text_bag(tokens, offsets))
        A = self.audio_enc(audio) * audio_present[:, None]
        C = self.ctx_enc(ctx)
        r = torch.sigmoid(self.rel(r_in))
        r = torch.cat([r[:, :1] * audio_present[:, None], r[:, 1:]], dim=1)

        alpha = None
        v = self.variant
        if v == "text_only":
            H = T
        elif v == "audio_only":
            H = A
        elif v == "concat_fusion":
            H = self.concat(torch.cat([A, T, C], dim=1))
        else:
            gate_in = torch.cat([A, T, C] + ([r] if self.uses_reliability else []), dim=1)
            logits = self.gate(gate_in)
            mask = torch.zeros(B, 3, device=ctx.device)
            mask[:, 0] = (1 - audio_present) * -1e4
            if v == "no_context":
                mask[:, 2] = -1e4
            alpha = torch.softmax(logits + mask, dim=1)
            H = alpha[:, 0:1] * A + alpha[:, 1:2] * T + alpha[:, 2:3] * C

        z = self.trunk(torch.cat([H, r], dim=1) if self.uses_reliability else H)
        return {
            "intent": self.intent(z),
            "objections": self.objections(z),
            "cues": self.cues(z),
            "readiness": self.readiness(z),
            "score": self.score(z).squeeze(1),
            "reliability": r,
            "alpha": alpha,
        }
