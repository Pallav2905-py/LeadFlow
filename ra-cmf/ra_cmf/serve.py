"""
RA-CMF inference service (contract: docs/RA-CMF-INTEGRATION.md).

    GET  /health   -> {"status": "ok", "model_version": "..."}
    POST /predict  -> predictions, per-modality reliability, fusion weights α, uncertainty

Run:  python -m ra_cmf.serve            (listens on 127.0.0.1:8000)
Env:  RA_CMF_HOST, RA_CMF_PORT, RA_CMF_AUDIO_ROOT (only audio files inside this folder are read;
      default: <LeadFlow>/storage)

Privacy: transcripts and audio are processed in memory only and are never logged.
"""

from __future__ import annotations

import json
import logging
import os
import time
from pathlib import Path

import numpy as np
import torch
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .audio import N_AUDIO_FEATURES, decode, features
from .features import CONTEXT_DIM, R_DIM
from .labels import ENGAGEMENT_CUES, INTENTS, OBJECTIONS, READINESS
from .model import RACMF
from .pipeline import collate, encode, uncertainty

ROOT = Path(__file__).resolve().parent.parent
ART = Path(os.environ.get("RA_CMF_ARTIFACTS", ROOT / "artifacts"))
AUDIO_ROOT = Path(os.environ.get("RA_CMF_AUDIO_ROOT", ROOT.parent / "storage")).resolve()
MAX_AUDIO_BYTES = 100 * 1024 * 1024
DETECT_THRESHOLD = 0.5
MIN_WORDS = 40  # guardrail: shorter conversations always need human review

log = logging.getLogger("ra_cmf")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

meta = json.loads((ART / "meta.json").read_text())
model = RACMF(N_AUDIO_FEATURES, CONTEXT_DIM, R_DIM, variant="ra_cmf")
model.load_state_dict(torch.load(ART / "ra_cmf.pt", map_location="cpu", weights_only=True))
model.eval()
torch.set_num_threads(2)
VOCAB = set(meta["vocab"])
A_MEAN = np.array(meta["audio_mean"], dtype=np.float32)
A_STD = np.array(meta["audio_std"], dtype=np.float32)
TEMPERATURE = float(meta["temperature"])
REVIEW_THRESHOLD = float(meta["review_threshold"])

app = FastAPI(title="RA-CMF inference", version=meta["model_version"], docs_url=None, redoc_url=None)


class Audio(BaseModel):
    path: str = Field(max_length=1000)


class Transcript(BaseModel):
    text: str | None = Field(default=None, max_length=200_000)
    language: str | None = Field(default=None, max_length=40)
    source: str | None = Field(default=None, max_length=40)
    asr_confidence: float | None = Field(default=None, ge=0, le=1)


class Context(BaseModel):
    lead_status: str | None = Field(default=None, max_length=40)
    previous_calls: int | None = Field(default=None, ge=0, le=10_000)
    call_duration_seconds: int | None = Field(default=None, ge=0, le=86_400)
    call_language: str | None = Field(default=None, max_length=40)


class PredictRequest(BaseModel):
    request_id: str | None = Field(default=None, max_length=120)
    call_id: str | None = Field(default=None, max_length=60)
    audio: Audio | None = None
    transcript: Transcript | None = None
    context: Context | None = None


def error(status: int, code: str, message: str):
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, exc: RequestValidationError):
    # Never echo the request body (it contains the transcript).
    fields = sorted({".".join(str(p) for p in e.get("loc", [])[1:]) for e in exc.errors()})
    return error(422, "INVALID_REQUEST", f"Invalid fields: {', '.join(fields)[:300]}")


def resolve_audio(path: str) -> Path | None:
    """Only files inside AUDIO_ROOT may be read (no path traversal, no symlinks out)."""
    p = Path(path).resolve()
    if AUDIO_ROOT not in p.parents or not p.is_file():
        return None
    if p.stat().st_size > MAX_AUDIO_BYTES:
        return None
    return p


@app.get("/health")
def health():
    return {"status": "ok", "model_version": meta["model_version"], "notice": meta["notice"]}


@app.post("/predict")
def predict(req: PredictRequest):
    t0 = time.perf_counter()
    warnings = []
    text = (req.transcript.text if req.transcript else None) or ""
    audio_feat = None
    if req.audio and req.audio.path:
        path = resolve_audio(req.audio.path)
        if path is None:
            warnings.append("The recording could not be read; predicted without audio.")
        else:
            try:
                audio_feat = features(decode(str(path)))
            except Exception:  # noqa: BLE001 – a broken file must not fail the request
                warnings.append("The recording could not be decoded; predicted without audio.")
    if not text.strip() and audio_feat is None:
        return error(422, "NO_INPUT", "A transcript or a readable recording is required.")
    if not text.strip():
        warnings.append("No transcript: content predictions are not meaningful without text.")

    ctx = req.context.model_dump() if req.context else {}
    asr_conf = req.transcript.asr_confidence if req.transcript else None
    item = encode(text, asr_conf, audio_feat, ctx, VOCAB, A_MEAN, A_STD)
    with torch.no_grad():
        out = model(*collate([item]))

    intent_p = torch.softmax(out["intent"][0], 0).numpy()
    obj_p = torch.sigmoid(out["objections"][0]).numpy()
    cue_p = torch.sigmoid(out["cues"][0]).numpy()
    ready_p = torch.softmax(out["readiness"][0] / TEMPERATURE, 0).numpy()
    score = float(torch.sigmoid(out["score"][0]))
    rel = out["reliability"][0].numpy()
    alpha = out["alpha"][0].numpy()
    if not text.strip():
        rel[1] = 0.0
    unc = uncertainty(ready_p, float(rel[1]))
    ready_label = READINESS[int(ready_p.argmax())]
    sig = item["signals"]
    too_short = sig["words"] < MIN_WORDS or sig["customer_share"] * sig["turns"] < 2
    if text.strip() and too_short:
        warnings.append("Very short conversation: the prediction is not reliable and needs human review.")
    lang_code, lang_conf, _ = item["language"]
    aq = item["audio_quality"]

    r2 = lambda v: round(float(v), 4)  # noqa: E731
    response = {
        "model_version": meta["model_version"],
        "predictions": {
            "intent": {"label": INTENTS[int(intent_p.argmax())], "probabilities": {k: r2(v) for k, v in zip(INTENTS, intent_p)}},
            "objections": sorted(
                [{"type": k, "probability": r2(v)} for k, v in zip(OBJECTIONS, obj_p) if v >= DETECT_THRESHOLD], key=lambda o: -o["probability"]
            ),
            "engagement_cues": sorted(
                [{"cue": k, "probability": r2(v)} for k, v in zip(ENGAGEMENT_CUES, cue_p) if v >= DETECT_THRESHOLD], key=lambda c: -c["probability"]
            ),
            "readiness": {"label": ready_label, "score": r2(score), "probabilities": {k: r2(v) for k, v in zip(READINESS, ready_p)}},
        },
        "reliability": {"audio": r2(rel[0]) if audio_feat is not None else None, "text": r2(rel[1]), "context": r2(rel[2]), "language_id": r2(rel[3])},
        "fusion_weights": {"audio": r2(alpha[0]), "text": r2(alpha[1]), "context": r2(alpha[2])},
        "uncertainty": {
            "score": r2(unc),
            "requires_review": bool(unc > REVIEW_THRESHOLD or ready_label == "Insufficient Information" or too_short),
            "method": "temperature-scaled entropy + text reliability",
        },
        "signals": {
            "language": {"code": lang_code, "confidence": r2(lang_conf)},
            "audio": {k: r2(v) for k, v in aq.items()} if aq else None,
            "transcript": {"words": item["signals"]["words"], "turns": item["signals"]["turns"], "out_of_vocabulary_rate": r2(item["signals"]["oov_rate"])},
        },
        "warnings": warnings,
        "notice": meta["notice"],
        "latency_ms": int((time.perf_counter() - t0) * 1000),
    }
    log.info("predict ok latency_ms=%s audio=%s", response["latency_ms"], audio_feat is not None)  # no content logged
    return response


def main():
    import uvicorn

    uvicorn.run(app, host=os.environ.get("RA_CMF_HOST", "127.0.0.1"), port=int(os.environ.get("RA_CMF_PORT", "8000")), access_log=False, log_level="warning")


if __name__ == "__main__":
    main()
