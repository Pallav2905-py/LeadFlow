# RA-CMF research model (prototype)

**Reliability-Aware Contextual Multimodal Fusion** for sales-call understanding, in Python/PyTorch.
LeadFlow calls it over HTTP (`RA_CMF_INFERENCE_URL`); the contract is in
[`docs/RA-CMF-INTEGRATION.md`](../docs/RA-CMF-INTEGRATION.md).
Full guide (what it is, why, how it was built, how to run and use it): [`docs/RA-CMF.md`](../docs/RA-CMF.md).

> **Status: working prototype trained on synthetic data.** There is no consented, annotated corpus of real
> LeadFlow calls yet. The model is trained on template-generated conversations whose labels are correct by
> construction, so it demonstrates the architecture end to end. It is **not validated on real customer calls**,
> and its numbers below describe the synthetic test set only.

## Quick start

```bash
# from the LeadFlow folder (needs python3 and ffmpeg; no GPU)
npm run ra-cmf:setup     # creates ra-cmf/.venv and installs CPU PyTorch
npm run ra-cmf           # serves on http://127.0.0.1:8000
npm run ra-cmf:train     # optional: retrain (writes ra-cmf/artifacts/)
```

Then set `RA_CMF_INFERENCE_URL=http://127.0.0.1:8000` in LeadFlow's `.env` and restart LeadFlow. Open a call and
use its **Research model** tab.

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | `{"status": "ok", "model_version": "ra-cmf-0.1.0-synthetic"}` |
| `POST /predict` | predictions, per-modality reliability, fusion weights α, uncertainty (see the contract) |

Environment: `RA_CMF_HOST` (default `127.0.0.1`), `RA_CMF_PORT` (`8000`), `RA_CMF_AUDIO_ROOT` (only audio files
inside this folder are read; default: LeadFlow's `storage/`).

## Architecture

```
recording  ─ ffmpeg 16 kHz ─ 16 acoustic/quality features ─ f_a ─ A'  ┐
transcript ─ hashed words, bigrams, char 3–4-grams ─ EmbeddingBag ─ f_t ─ T' ├─ α = softmax(g(A',T',C',r)) ─ H = Σ α·M' ┐
context    ─ lead status, previous calls, duration, language, turns ─ f_c ─ C'  ┘                                │
reliability signals R ─ g_r ─ r = (r_audio, r_text, r_context, r_language-ID) ───────────────────────────────────┴─ heads
heads: intent (7) · objections (8, multi-label) · engagement cues (6, multi-label) · readiness (4) + score
uncertainty: 0.7 · normalised entropy of the temperature-scaled readiness distribution + 0.3 · (1 − r_text)
```

- **Audio branch** (`audio.py`): signal-quality and timing features measured from the waveform: level, noise floor, estimated SNR,
  speech activity, clipping, zero-crossing rate, spectral centroid and flatness, high-band energy and pauses. It carries quality
  information only; it never infers emotions or psychology from voice.
- **Text branch** (`features.py`): a fastText-style multilingual encoder over hashed sub-word features. It handles Devanagari, Latin
  script and code-mixing without a tokenizer download, and it is speaker-aware (agent and customer words are hashed separately).
- **Reliability signals R**: audio SNR, clipping and speech ratio; ASR confidence (if any), `[inaudible]` rate, speaker labels, length,
  out-of-vocabulary rate; language-ID confidence and script mixing; how much call metadata is present and whether it matches the
  detected language. `g_r` learns to map them to per-modality reliability (trained against the known corruption levels).
- **Gated fusion**: missing modalities (no recording) are masked out of α.

## Training data (synthetic)

`synth.py` generates conversations in English, Hindi, Marathi, Hindi-English and Marathi-English from phrase banks (greetings, intents,
requirements, eight objection types with optional resolution, six engagement cues, next steps). It also simulates:
ASR word drops and mangling, `[inaudible]` markers, truncated transcripts, missing speaker labels and missing or contradicting
metadata. Readiness comes from a transparent scoring rule (`readiness_from_components`) plus noise: it is an **assumption of the
dataset**, not a finding about customers.

Audio examples are random crops of the two sample recordings with injected white, pink or babble noise (−5 to 30 dB SNR),
telephone band-limiting and clipping. Each crop is paired with a conversation of similar transcript quality, because noisy audio
usually comes with worse ASR. Audio content is not linked to the labels, so the model learns quality, not meaning, from audio.

## Results on the synthetic test set

`npm run ra-cmf:train` writes `artifacts/evaluation-results.json` in LeadFlow's results format (`docs/research-results-template.json`).
An admin can upload it on the Research page; its `dataset_description` states that the data is synthetic.

| Model | Readiness macro-F1 | Intent macro-F1 | ECE ↓ | Brier ↓ | Flagged for review | Mean α (audio / text / context) |
| --- | --- | --- | --- | --- | --- | --- |
| **RA-CMF (proposed)** | 0.654 | 0.942 | 0.035 | 0.148 | 26% | 0.01 / 0.82 / 0.17 |
| Text-only baseline | 0.726 | 0.944 | 0.030 | 0.161 | 14% | – |
| Audio-only baseline | 0.156 | 0.087 | 0.030 | 0.354 | 100% | – |
| Conventional fusion (concat) | 0.689 | 0.930 | 0.023 | 0.148 | 10% | – |
| Ablation: no reliability | 0.761 | 0.945 | 0.021 | 0.142 | 9% | 0.01 / 0.85 / 0.14 |
| Ablation: no context | 0.681 | 0.945 | 0.025 | 0.151 | 27% | 0.03 / 0.97 / 0.00 |

Robustness (readiness macro-F1 / ECE, RA-CMF vs text-only):

| Test set | RA-CMF F1 | Text-only F1 | RA-CMF ECE | Text-only ECE |
| --- | --- | --- | --- | --- |
| Noisy (ASR error level 35–70%) | 0.609 | 0.659 | 0.084 | 0.072 |
| Incomplete transcripts (all truncated) | 0.530 | 0.571 | 0.091 | 0.071 |
| Code-switched only (hi-en, mr-en) | 0.670 | 0.726 | 0.029 | 0.042 |

Test set: 2,000 synthetic conversations (robustness sets: 1,000 each); one training seed; every model selected on the same
validation task loss. Latency and memory per model are in the results file.

**Finding so far: the hypothesis is not supported on this benchmark.** The full RA-CMF model scores *below* the text-only baseline
and below its own "no reliability" ablation, also on the noisy and truncated test sets. Gated fusion without the reliability
pathway is the best model here. Possible reasons to investigate: the reliability pathway (shared with the prediction heads) adds
capacity that the small synthetic dataset does not support; the synthetic audio carries no task information (α_audio ≈ 0.01);
and single-seed differences of a few points may not be significant. These are research questions, not conclusions; they need
multiple seeds and, above all, real annotated calls.

What these numbers can and cannot say:
- They compare architectures on **the same synthetic task**: for example, whether reliability-aware fusion holds up better than a
  text-only model when transcripts are noisy. They say nothing about accuracy on real calls.
- The synthetic readiness labels follow a hand-written rule, so a ceiling on accuracy is set by the noise in that rule.
- Real evaluation needs consented recordings, a label guide, at least two annotators and speaker-disjoint splits (see the Research
  page's dataset plan).

## Known limitations

- Phrase-bank language is narrower than real speech. Real transcripts contain many words the model has never seen; this shows up
  as a high *unfamiliar words* rate and lower transcript reliability, and such calls are usually flagged for human review.
- The model can be overconfident on very short conversations. The service therefore always flags calls with fewer than 40 words or
  fewer than two customer turns for human review, with a warning.
- Only two source recordings feed the audio-quality branch.
- CPU only; inference takes well under a second for a typical call, plus audio decoding time.

## Files

| File | Purpose |
| --- | --- |
| `ra_cmf/labels.py` | label sets (kept in sync with `src/constants/index.js`) |
| `ra_cmf/synth.py` | synthetic multilingual conversation generator |
| `ra_cmf/audio.py` | ffmpeg decoding, acoustic/quality features, augmentation |
| `ra_cmf/features.py` | text hashing, language ID, context vector, reliability signals |
| `ra_cmf/pipeline.py` | shared encoding for training and serving |
| `ra_cmf/model.py` | the RA-CMF network and the baseline/ablation variants |
| `ra_cmf/train.py` | training, calibration, evaluation, results file |
| `ra_cmf/serve.py` | FastAPI inference service |
| `artifacts/` | `ra_cmf.pt`, `meta.json`, `evaluation-results.json` |
