# RA-CMF integration guide

RA-CMF (Reliability-Aware Contextual Multimodal Fusion) runs **outside** the Next.js app, in Python/PyTorch.
LeadFlow never runs the model itself: it calls an HTTP inference service. A working prototype of that service
is included in [`ra-cmf/`](../ra-cmf/README.md) (trained on **synthetic** conversations – see its README for
what that means). When the service is not configured or not reachable, the Research page shows
**"Research prototype – model service not connected"** and no RA-CMF predictions are made.

This document is the contract between the two sides.

---

## 1. Configuration

```env
# .env (server only – never a NEXT_PUBLIC_ variable)
RA_CMF_INFERENCE_URL=http://127.0.0.1:8000
```

Run the included service:

```bash
npm run ra-cmf:setup   # once: Python venv + CPU PyTorch (needs python3 and ffmpeg)
npm run ra-cmf:train   # optional: retrain (writes ra-cmf/artifacts/)
npm run ra-cmf         # serve on 127.0.0.1:8000
```

- Empty → the integration is "not configured"; nothing is called.
- Set → the Research page calls `GET {URL}/health` to show "Connected (version x)" or "Model not connected".

The client lives in `src/services/ra-cmf.service.js`:

| Function | Purpose |
| --- | --- |
| `isConfigured()` | `true` when `RA_CMF_INFERENCE_URL` is set |
| `healthCheck()` | `GET /health`, 3 s timeout → `{ configured, connected, modelVersion, error }` |
| `predict({ callId, audioPath, transcript, context })` | `POST /predict`, 60 s timeout → prediction JSON (below) |

Also `runPrediction(user, callId)` (builds the request from the call, validates the response with
`src/lib/validation/ra-cmf.js` and stores it) and `listCallPredictions(user, callId)`.

The call page has a **Research model** tab with a "Run RA-CMF" button (user-triggered only), backed by
`GET/POST /api/calls/:id/ra-cmf`.

---

## 2. `GET /health`

Response `200`:

```json
{ "status": "ok", "model_version": "ra-cmf-0.1.0" }
```

Any other status code, a timeout (3 s) or `status` other than `"ok"` is shown as "Model not connected".

---

## 3. `POST /predict`

### Request

```json
{
  "request_id": "665f1c2e9b1e8a0012345678-1733650000000",
  "call_id": "665f1c2e9b1e8a0012345678",
  "audio": { "path": "/absolute/path/on/shared/storage/recording.wav" },
  "transcript": {
    "text": "Agent: Namaste…\nCustomer: …",
    "language": "Hindi-English",
    "source": "MANUAL",
    "asr_confidence": null
  },
  "context": {
    "lead_status": "INTERESTED",
    "previous_calls": 2,
    "call_duration_seconds": 312,
    "call_language": "HINDI_ENGLISH"
  }
}
```

- `audio` is `null` when the call has no recording (the model must handle missing modalities – this is part of
  the robustness study). LeadFlow stores recordings on local disk; for a remote service, replace `path` with an
  upload or a signed URL when that storage exists.
- Transcripts and audio are personal data: the service must not log them and must run in an environment the
  organization controls.

### Response `200`

```json
{
  "model_version": "ra-cmf-0.1.0",
  "predictions": {
    "intent": { "label": "Purchase Consideration", "probabilities": { "Product Inquiry": 0.08, "Purchase Consideration": 0.71, "Not Interested": 0.04 } },
    "objections": [{ "type": "price", "probability": 0.64 }],
    "engagement_cues": [{ "cue": "asked_for_demo", "probability": 0.58 }],
    "readiness": { "label": "High", "score": 0.73 }
  },
  "reliability": { "audio": 0.42, "text": 0.88, "context": 0.65, "language_id": 0.91 },
  "fusion_weights": { "audio": 0.18, "text": 0.61, "context": 0.21 },
  "uncertainty": { "score": 0.27, "requires_review": false, "method": "temperature-scaled entropy" },
  "latency_ms": 840
}
```

Optional extra fields (returned by the included service and shown in the UI): `signals` (detected language,
audio SNR / speech activity / duration, transcript word and turn counts, out-of-vocabulary rate – never
content), `warnings` (e.g. recording could not be decoded) and `notice` (e.g. "trained on synthetic data").

The included service only reads audio files inside `RA_CMF_AUDIO_ROOT` (default: LeadFlow's `storage/`
folder), listens on `127.0.0.1` only and never logs transcripts or audio.

| Field | Meaning |
| --- | --- |
| `predictions.*` | Outputs of the prediction heads. Labels must use LeadFlow's values (`CUSTOMER_INTENTS`, `OBJECTION_TYPES` in `src/constants/index.js`; readiness `High / Medium / Low / Insufficient Information`). |
| `reliability` | Estimated reliability per modality, 0–1 (higher = more trustworthy). |
| `fusion_weights` | The per-call weights α (αa, αt, αc); must sum to 1. |
| `uncertainty` | Calibrated uncertainty; `requires_review: true` flags the call for a human. |
| `model_version` | Exact model/checkpoint identifier; stored with every prediction. |

Errors: return a non-2xx status with `{ "error": { "code": "…", "message": "…" } }`. LeadFlow maps failures to
`RA_CMF_ERROR`, `RA_CMF_TIMEOUT` or `RA_CMF_UNREACHABLE` and never retries automatically.

---

## 4. Storing predictions

Predictions are stored **separately** from Gemini output:

- `LeadScore` with `source: "RA_CMF"`, `readiness` (enum `HIGH | MEDIUM | LOW | INSUFFICIENT_INFORMATION`),
  `score` (0–100, i.e. `round(readiness.score * 100)`), `explanation` (JSON with `callId`, `reliability`,
  `fusion_weights`, `uncertainty`, `predictions`, `signals`, `warnings`, `notice`), `modelVersion` and
  `analysisId: null`.
- Gemini scores keep `source: "GEMINI_HEURISTIC"`. The lead's `latestReadiness` fields stay Gemini-only until
  the team decides (based on evaluation results) which source to prefer.

## 5. Showing predictions

The call page's **Research model** tab shows the latest prediction **next to** the LeadFlow AI analysis tab,
never merged into it:

- predicted labels with probabilities,
- a small bar for each modality's reliability and fusion weight,
- the uncertainty and a review flag,
- the model version, with the label "Research model".

---

## 6. Evaluation results

Evaluation numbers are uploaded on the Research page (admin only) as a JSON file following
`docs/research-results-template.json`. Rules enforced by the server (`src/lib/validation/research.js`):

- `schema_version` must be `"1.0"`; `dataset_description` is required.
- `experiment_key` must match a key from the experiment plan (`text_only_baseline`, `audio_only_baseline`,
  `multimodal_fusion_baseline`, `ra_cmf`, `ablation_no_reliability`, `ablation_no_context`, `robustness_noise`,
  `robustness_incomplete_transcript`, `robustness_code_switching`).
- Metrics are `null` (not measured) or numbers; F1/precision/recall/ECE/Brier/AUC must be in 0–1; WER/CER ≥ 0.
- Each result must contain at least one measured number – the empty template is rejected on purpose.
- `confusion_matrix` must be square with one row/column per label (rows = true label).
- Per-language keys are codes such as `en`, `hi`, `mr`, `hi-en`, `mr-en`.
- `outcome_prediction` (ROC-AUC, PR-AUC) is only accepted when `is_real_outcome_data` is `true`. Simulated or
  annotated conversations cannot establish real conversion-prediction performance.
