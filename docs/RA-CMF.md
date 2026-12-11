# RA-CMF: Reliability-Aware Contextual Multimodal Fusion

**The complete guide to the RA-CMF feature in LeadFlow: what it is, why it exists, how it was built, how it works, and how to run and use it.**

| | |
| --- | --- |
| **Model version** | `ra-cmf-0.1.0-synthetic` |
| **Status** | Working research prototype, connected to LeadFlow |
| **Trained on** | Synthetic (computer-generated) sales conversations |
| **Validated on real calls?** | **No.** This needs consented, annotated real recordings. |
| **Code** | [`ra-cmf/`](../ra-cmf/) (Python / PyTorch service) and the LeadFlow integration in `src/` |
| **Related documents** | [`ra-cmf/README.md`](../ra-cmf/README.md) (developer quick reference) · [`RA-CMF-INTEGRATION.md`](RA-CMF-INTEGRATION.md) (HTTP contract) |

> **Read this first.** RA-CMF works end to end: it reads a real call recording, transcript and context and returns a
> prediction in about a second. But it has only learned from generated conversations, not real customers. Treat
> its output as a demonstration of the research method, **never** as a basis for business decisions. The app says
> the same on every prediction.

---

## Contents

1. [Summary](#1-summary)
2. [What RA-CMF is](#2-what-ra-cmf-is)
3. [Why it exists: the problem](#3-why-it-exists-the-problem)
4. [Purpose and goals](#4-purpose-and-goals)
5. [How it is useful, and to whom](#5-how-it-is-useful-and-to-whom)
6. [How it fits into LeadFlow](#6-how-it-fits-into-leadflow)
7. [How the model works](#7-how-the-model-works)
8. [How it was built, step by step](#8-how-it-was-built-step-by-step)
9. [Training data](#9-training-data)
10. [Training procedure](#10-training-procedure)
11. [Results and what they mean](#11-results-and-what-they-mean)
12. [How to run it](#12-how-to-run-it)
13. [How to use it in LeadFlow](#13-how-to-use-it-in-leadflow)
14. [Using the API directly](#14-using-the-api-directly)
15. [Privacy, security and responsible use](#15-privacy-security-and-responsible-use)
16. [Troubleshooting](#16-troubleshooting)
17. [Limitations and next steps](#17-limitations-and-next-steps)
18. [File reference](#18-file-reference)
19. [Glossary](#19-glossary)

---

## 1. Summary

LeadFlow records and transcribes sales calls in English, Hindi, Marathi and code-mixed speech (Hinglish and
Marathi-English). Phone calls are messy. The audio can be noisy, speech recognition makes mistakes, transcripts can be
cut off, and call details can be missing. A model that trusts every input equally will be misled by whichever input is
worst.

**RA-CMF is a model that first estimates how trustworthy each input is, then combines the inputs according to that
trust.** It reads three sources:

- the **recording**,
- the **transcript**,
- the **call context** (lead status, earlier calls, duration, language).

It then predicts the customer's intent, objections, engagement cues and readiness, plus an uncertainty score that says
when a person should check the result.

In LeadFlow, RA-CMF runs as a separate Python service. You start it from a call's **Research model** tab. Its results
are stored and shown separately from the LeadFlow AI analysis and never change any lead data.

---

## 2. What RA-CMF is

The name describes the method:

| Part of the name | Meaning |
| --- | --- |
| **Reliability-Aware** | For every call, the model estimates how reliable each input is. Examples: "this audio is very noisy" or "this transcript is full of recognition errors". |
| **Contextual** | Besides what was said, it uses the conversation's context: the lead's status, how many earlier calls there were, the call length and the language. |
| **Multimodal** | It combines different kinds of input (*modalities*): audio, text and structured context. |
| **Fusion** | It merges the three inputs into one internal representation before predicting. |

The core idea fits in one sentence: **give more weight to the inputs that look trustworthy for this particular call,
and less to the ones that do not.**

### The formula

The model computes per-call fusion weights α (alpha) and mixes the encoded inputs with them:

```
α = softmax( g(A′, T′, C′, r) )          one weight per input, the three weights sum to 1
H = α_a · A′  +  α_t · T′  +  α_c · C′     the fused representation
```

| Symbol | Meaning |
| --- | --- |
| A′, T′, C′ | Encoded audio, transcript and context. Each is a 64-number vector in a shared space. |
| r | Estimated reliability of audio, text, context and language identification, each between 0 and 1. |
| g | A small neural network (the *gate*) that decides the weights from the inputs and their reliability. |
| α_a, α_t, α_c | Fusion weights for audio, text and context. |
| H | The fused vector that the prediction heads read. |

If a call has no recording, the audio weight is forced to 0 and the other two share the whole weight.

### RA-CMF compared with the LeadFlow AI analysis

LeadFlow has two separate ways of understanding a call. They are deliberately kept apart.

| | LeadFlow AI analysis (*AI analysis* tab) | RA-CMF (*Research model* tab) |
| --- | --- | --- |
| What it is | A general-purpose large language model with a prompt | A small, purpose-built neural network (6.3 million parameters) |
| Reads | Transcript only | Recording + transcript + context |
| Knows how reliable its inputs are | No | Yes: estimates and shows reliability per input |
| Output | Rich text: summary, quotes, next action | Numbers: probabilities, reliability, weights, uncertainty |
| Runs | On an external AI service | Locally, on your own machine (CPU) |
| Speed | Seconds to tens of seconds | About 1 ms for the model, plus audio decoding (under a second in total) |
| Status | In daily use | Research prototype |

---

## 3. Why it exists: the problem

### Real sales calls are unreliable inputs

| Problem | Example | Effect on a model that trusts everything |
| --- | --- | --- |
| Noisy audio | Traffic, a weak mobile signal, two people talking at once | The transcript gets worse, and audio features become meaningless |
| Speech-recognition errors | "budget" recognised as "budge it"; dropped words | Wrong words lead to wrong conclusions |
| Code-switching | "Price थोड़ा ज़्यादा लग रहा है, can you give a discount?" | Language detection and word meanings become uncertain |
| Incomplete transcripts | The recording stops mid-call | The decisive part of the conversation is missing |
| Missing context | No lead status, unknown call language | Less background to interpret the call |

A conventional multimodal model learns a fixed way of combining inputs. When one input is broken on a particular call,
it still relies on it as usual. That is exactly when it makes mistakes.

### The research question

> Does reliability-aware, context-sensitive fusion of audio and multilingual transcript information improve the
> robustness of sales-conversation classification compared with unimodal and conventional multimodal baselines,
> especially when one or more input sources are noisy or incomplete?

### The hypothesis

> A fusion method that explicitly uses estimated modality reliability and conversation context may be more robust
> than one that ignores source quality. **This must be tested; improvement is not assumed.**

RA-CMF is the implementation that lets this hypothesis be tested, with the comparison models (baselines and ablations)
built and evaluated the same way.

---

## 4. Purpose and goals

### Why it was built inside LeadFlow

1. **To make the research concrete.** Before this work, LeadFlow's Research page described RA-CMF and tracked
   experiments, but no model existed. Now the architecture runs on real calls in the real app.
2. **To give the planned experiments a working test bed.** All nine experiments on the Research page have real
   measured results: the text-only, audio-only and conventional-fusion baselines, the proposed model, two ablations and
   three robustness tests.
3. **To prove the integration.** The contract between LeadFlow and a model service was written in advance
   (`RA-CMF-INTEGRATION.md`). The prototype follows it, so a better model trained later on real data can replace it
   **without any change to LeadFlow**.
4. **To make reliability visible.** For every call, the tab shows how trustworthy each input looked and how much the
   model relied on it. That is useful for understanding a call even before the predictions are good.

### What it is not

- Not a replacement for the LeadFlow AI analysis.
- Not a conversion predictor. Its readiness score is a heuristic estimate, not a probability that the customer will buy.
- Not a tool that acts on its own. It never changes a lead, schedules anything or contacts anyone.
- Not an emotion detector. The audio branch measures signal quality only and makes no judgement about the speaker's
  feelings or personality.

---

## 5. How it is useful, and to whom

| Who | How RA-CMF helps today | Limits to keep in mind |
| --- | --- | --- |
| **Researchers / project team** | A complete, reproducible pipeline: data generation → training → calibration → evaluation → serving → UI. Baselines and ablations are trained identically. Results are written in LeadFlow's results format and can be uploaded to the Research dashboard. | Numbers describe synthetic data only. |
| **Reviewers / evaluators** | Shows the method running on a real call, with transparent reliability bars, fusion weights and an uncertainty flag, and with honest, documented results. | It is a prototype; see the results section. |
| **Sales managers (future)** | Once trained on real annotated calls, it would give a fast, local, low-cost second opinion that knows when a call is too noisy or too short to judge. | Not ready for decisions now. |
| **Sales reps (future)** | A "needs human review" flag on calls whose audio or transcript is unreliable, so nobody trusts a bad transcript blindly. | Today the flag already works as a quality signal; the predictions themselves are not validated. |

The most useful output **today** is the reliability information:
- the estimated audio signal-to-noise ratio,
- the transcript reliability,
- the share of unfamiliar words,
- the language-identification confidence,
- the review flag.

These are measured from the actual call and help judge whether that call's transcript and analysis can be trusted.

---

## 6. How it fits into LeadFlow

```
 Browser ──► LeadFlow (Next.js)                                     RA-CMF service (Python, 127.0.0.1:8000)
            │                                                       │
            │  Call page → "Research model" tab → Run RA-CMF        │
            │  POST /api/calls/:id/ra-cmf                           │
            │    ├─ check login, organization, rate limit           │
            │    ├─ load call, transcript, lead status, earlier calls
            │    ├─ POST /predict ─────────────────────────────────►├─ read recording (only inside storage/)
            │    │                                                  ├─ encode audio, text, context
            │    │                                                  ├─ estimate reliability, fuse, predict
            │    │◄──────────────────────────────── JSON result ─────┤
            │    ├─ validate the JSON against the contract (zod)
            │    └─ store as LeadScore { source: "RA_CMF" }
            │  Tab shows the prediction
            │
            │  Research page → Integration status: GET /health ────►│
```

Key design decisions:

- **Separate process.** The model runs in Python/PyTorch, not inside the Next.js app, so either side can change or be
  replaced independently. LeadFlow only knows the URL in `RA_CMF_INFERENCE_URL`.
- **User-triggered only.** RA-CMF runs only when someone presses *Run RA-CMF*. Nothing runs automatically.
- **Stored separately.** Results are saved as `LeadScore` records with `source: "RA_CMF"`. The LeadFlow AI scores
  (`GEMINI_HEURISTIC`) and the lead's displayed readiness are untouched.
- **Validated before storing.** Every response is checked against a schema
  (`src/lib/validation/ra-cmf.js`). A faulty service cannot write malformed data.
- **Optional.** If the URL is empty or the service is down, LeadFlow works normally, and the tab and Research page say
  the model is not connected.

---

## 7. How the model works

### 7.1 Overview

```
recording  ─ ffmpeg (16 kHz mono) ─ 16 acoustic/quality features ─ audio encoder f_a ──► A′ ┐
transcript ─ hashed words, bigrams, character 3–4-grams ─ text encoder f_t ────────────► T′ ├─► gate g ─► α ─► H = Σ α·M′ ─┐
context    ─ lead status, earlier calls, duration, language, turns ─ context encoder f_c ─► C′ ┘                           │
reliability signals R (14) ─ reliability estimator g_r ─► r = (audio, text, context, language-ID) ─────────────────────────┤
                                                                                                                          ▼
                                    prediction heads:  intent · objections · engagement cues · readiness (+ score)
                                    uncertainty and the human-review flag
```

### 7.2 Inputs

#### Audio branch: 16 features measured from the waveform (`ra_cmf/audio.py`)

The recording is decoded with **ffmpeg** to 16 kHz mono (up to the first 15 minutes) and cut into 25 ms frames every
10 ms.

| Feature | What it measures |
| --- | --- |
| Duration (log) | Length of the recording |
| Loudness mean and spread (dB) | Overall level and how much it varies |
| Noise floor (10th percentile, dB) | How loud the quietest parts are, i.e. the background noise |
| Speech level (90th percentile, dB) | How loud speech is |
| Estimated SNR | Speech level minus noise floor: higher means cleaner audio |
| Speech ratio | Share of frames with speech activity |
| Clipping ratio | Share of distorted (maxed-out) samples |
| Zero-crossing rate mean and spread | A rough indicator of noisiness and voicing |
| Spectral centroid mean and spread | Where the sound's energy sits in frequency |
| Spectral flatness | How noise-like (flat) the spectrum is |
| High-band energy ratio | Energy above 3.4 kHz: low for narrow-band phone audio |
| Pauses per minute; mean pause length | Silences of at least 300 ms |

The audio branch carries **signal-quality information only**. It does not try to understand speech content or infer
emotions.

#### Text branch: a multilingual hashed sub-word encoder (`ra_cmf/features.py`)

The transcript is split into speaker turns ("Agent:", "Sales rep:", "Customer:" and similar). Each word produces
several hashed features:

- the word itself, and the word tagged with its speaker (so "price" from the customer differs from "price" from the
  agent),
- each pair of consecutive words (bigram),
- character 3-grams and 4-grams of the word.

The features are hashed into 131,072 buckets, each with a learned 48-number embedding that is then averaged. This is
the approach of the fastText family of models. It works for Devanagari and Latin script and for code-mixed text, it
tolerates spelling errors through the character n-grams, and it needs no tokenizer or model download. At most 6,000
features are used per transcript.

#### Context branch: 22 numbers (`context_vector`)

- Lead status (7 statuses, plus "unknown").
- Number of earlier calls with this lead, plus a "missing" flag.
- Call duration, plus a "missing" flag.
- Call language (6 values, plus "unknown").
- Number of turns, number of words, and the customer's share of turns.

#### Reliability signals R: 14 numbers (`reliability_inputs`)

| Group | Signals |
| --- | --- |
| Audio | Recording present; normalised SNR; clipping; speech ratio |
| Transcript | Speech-recognition confidence (if available) and a "missing" flag; rate of `[inaudible]` markers; share of turns with speaker labels; length; **out-of-vocabulary rate** (share of words never seen in training) |
| Language | Language-identification confidence; whether the script is mixed |
| Context | Share of call metadata present; whether the stated call language matches the detected language |

Language identification combines the script (Devanagari or Latin) with Hindi, Marathi and English marker words such as
है / आहे / "the", and returns `en`, `hi`, `mr`, `hi-en` or `mr-en` with a confidence.

### 7.3 Network (`ra_cmf/model.py`)

| Component | Structure |
| --- | --- |
| Text encoder f_t | EmbeddingBag (131,072 × 48, mean) → 2-layer MLP → 64 |
| Audio encoder f_a | 2-layer MLP, 16 → 64 → 64 |
| Context encoder f_c | 2-layer MLP, 22 → 64 → 64 |
| Reliability estimator g_r | 2-layer MLP, 14 → 32 → 4, sigmoid |
| Gate g | 2-layer MLP, (3 × 64 + 4) → 32 → 3, softmax, with missing inputs masked out |
| Shared trunk | LayerNorm → Linear (64 + 4 → 64) → GELU → Dropout 0.1 |
| Heads | Intent (7), objections (8, multi-label), engagement cues (6, multi-label), readiness (4), readiness score (1) |

Total: **6.34 million parameters**, 6.29 million of them in the text embedding table. Weights file: 25 MB.

### 7.4 Outputs

| Output | Values |
| --- | --- |
| Intent | Product Inquiry, Interested, Price Comparison, Purchase Consideration, Not Interested, Requires More Information, Unclear, each with a probability |
| Objections | price, budget, trust, feature, timing, competitor, authority, other; those with probability ≥ 50% are reported |
| Engagement cues | asked questions, requested demo, requested pricing, committed to a next step, hesitation, disengaged; those ≥ 50% are reported |
| Readiness | High, Medium, Low, Insufficient Information (with probabilities), plus a 0–1 score that LeadFlow shows as 0–100 |
| Reliability | Audio (null without a recording), text, context, language-ID: each 0–1 |
| Fusion weights α | Audio, text, context: they sum to 1 |
| Uncertainty | A 0–1 score, the human-review flag and the method used |
| Signals | Detected language, audio SNR, speech activity, analysed duration, transcript words and turns, unfamiliar-word rate. These are measurements only, never content. |
| Warnings, notice | For example "the recording could not be decoded", or "trained on synthetic data" |

The labels are the same as LeadFlow's own label lists (`src/constants/index.js`), so results line up with the rest of
the app.

### 7.5 Uncertainty and the human-review flag

```
uncertainty = 0.7 × normalised entropy of the calibrated readiness probabilities
            + 0.3 × (1 − transcript reliability)
```

- **Calibration.** Readiness probabilities are divided by a *temperature* (1.45) fitted on validation data, so a "90%"
  means roughly 90%.
- **Review flag.** It is raised when any of these is true:
  - the uncertainty is above 0.45,
  - the readiness is *Insufficient Information*,
  - the conversation has fewer than 40 words or fewer than two customer turns. This last rule is a guardrail added
    because the model was observed to be overconfident on very short calls.

---

## 8. How it was built, step by step

### Step 0: Starting point

LeadFlow already had:
- a Research page describing RA-CMF, with an experiment plan and a results upload,
- a written HTTP contract (`RA-CMF-INTEGRATION.md`),
- an empty `RA_CMF_INFERENCE_URL` setting,
- a client (`src/services/ra-cmf.service.js`) that could check the service's health but had nothing to call.

### Step 1: Environment

The work had to run on an ordinary laptop: 4 CPU cores and no GPU. A Python virtual environment (`ra-cmf/.venv`) was
created with the CPU build of PyTorch, NumPy, FastAPI and Uvicorn, with versions pinned in
`ra-cmf/requirements.txt`. ffmpeg, already on the system, decodes audio.

### Step 2: Shared label sets

`ra_cmf/labels.py` copies LeadFlow's intents, objection types, readiness levels, lead statuses and call languages, so
the two systems speak the same vocabulary.

### Step 3: Training data, since no real dataset exists

No consented, annotated corpus of real sales calls existed, so a **synthetic data generator** was written
(`ra_cmf/synth.py`). It assembles conversations from phrase banks in five language styles and records exactly which
intent, objections and cues it put in, so the labels are correct by construction. It also corrupts transcripts the way
speech recognition does and removes metadata at random. See [section 9](#9-training-data).

### Step 4: Audio features and augmentation

`ra_cmf/audio.py` measures the 16 quality features from a waveform. To teach the model what bad audio looks like, it
builds an **audio bank**: random crops of the two sample recordings with added noise (white, pink or babble at −5 to
30 dB SNR), simulated phone-line band-limiting and clipping. Because the degradation is known, each crop gets a
reliability target.

### Step 5: Text, context, language and reliability features

`ra_cmf/features.py` implements the hashed text features, speaker parsing, language identification, the context vector
and the 14 reliability signals.

### Step 6: One shared encoding path

`ra_cmf/pipeline.py` turns raw inputs into model inputs. Training and the live service use **the same function**, so
the model sees the same kind of input in both. A mismatch here (train/serve skew) is a common source of bugs.

### Step 7: The model and its comparison variants

`ra_cmf/model.py` implements RA-CMF and, through a `variant` switch, the comparison models from the experiment plan:

| Variant | Experiment on the Research page |
| --- | --- |
| `ra_cmf` | Proposed RA-CMF |
| `text_only` | Text-only baseline |
| `audio_only` | Audio-only baseline |
| `concat_fusion` | Conventional multimodal fusion baseline (concatenation, no gate, no reliability) |
| `no_reliability` | Ablation: without reliability estimation |
| `no_context` | Ablation: without context |

### Step 8: Training, calibration and evaluation

`ra_cmf/train.py` does the following:
- generates the data,
- trains all six variants with identical settings,
- calibrates each one,
- evaluates them on a held-out test set and three robustness sets,
- writes three files: the model weights, a metadata file and an evaluation file in LeadFlow's results format.

See [section 10](#10-training-procedure) and [section 11](#11-results-and-what-they-mean).

### Step 9: Inference service

`ra_cmf/serve.py` is a FastAPI application with `GET /health` and `POST /predict`. It loads the trained model at
startup. On each request it:
1. validates the request,
2. reads the recording, but only from LeadFlow's `storage/` folder,
3. encodes the inputs and runs the model,
4. answers in the contract format.

It listens only on `127.0.0.1` and never logs transcripts or audio.

### Step 10: LeadFlow integration

| Piece | File |
| --- | --- |
| Response schema (zod) | `src/lib/validation/ra-cmf.js` |
| `runPrediction()` and `listCallPredictions()`: build the request from the call, validate the answer, store a `LeadScore` | `src/services/ra-cmf.service.js` |
| API: `GET` / `POST /api/calls/:id/ra-cmf` | `src/app/api/calls/[id]/ra-cmf/route.js` |
| *Research model* tab | `src/components/research/ra-cmf-panel.jsx`, `src/components/calls/call-detail-tabs.jsx`, `src/app/(dashboard)/calls/[id]/page.jsx` |
| Status texts | Research page, integration status card, Settings → AI |
| Setup | `npm run ra-cmf:setup`, `ra-cmf`, `ra-cmf:train`; `RA_CMF_INFERENCE_URL` in `.env` / `.env.example` |

No database schema change was needed: the existing `LeadScore` model (with `source: "RA_CMF"`) was designed for this.

### Step 11: Testing

- **Contract and security tests against the service:**
  - A health check.
  - A prediction with a transcript only.
  - An audio path outside `storage/`, which is refused and the prediction continues without audio.
  - A `../.env` path-traversal attempt, which is refused.
  - An out-of-range field, which is rejected without echoing the request body.
  - A check that the log contains no transcript content.
- **End-to-end tests in a browser** on a production build, with a temporary test database:
  - predictions for all 8 sample transcripts,
  - uploading the full sample recording, automatic transcription, then *Run RA-CMF* from the tab (under one second),
  - the stored result,
  - the Research page showing "Prototype model connected",
  - uploading the evaluation file to the Research dashboard, where all 9 results passed validation.

### Step 12: A fairness fix and a guardrail

- **Fair checkpoint selection.** The first full run picked each model's best checkpoint by its own validation loss,
  and for RA-CMF that loss included an extra reliability term. The protocol was changed so that every model is
  selected on the same task loss, with 12 epochs. The model was retrained once with this rule. Its results were
  reported unchanged; they were not tuned further.
- **Short-call guardrail.** The model gave a 2-line conversation "High" readiness with very low uncertainty. Short
  conversations are now always flagged for review, with a warning.

---

## 9. Training data

### 9.1 Synthetic conversations (`ra_cmf/synth.py`)

| Property | Value |
| --- | --- |
| Training / validation / test | 6,000 / 1,000 / 2,000 conversations |
| Robustness sets | 1,000 each: noisy, truncated, code-switched |
| Languages | English 20%, Hindi 20%, Marathi 15%, Hindi-English 30%, Marathi-English 15% |
| Code-mixed styles | Lines drawn from Devanagari (55%), romanized (30%) and English (15%) phrase banks |
| Building blocks | Greeting, pitch, the customer's intent statement, questions and answers, requirements (budget, quantity, timeline, feature), up to two objections (optionally resolved), pricing or demo requests, next step, closing |

**How labels are made.**
- The intent is chosen first.
- Cues, objections and requirements are drawn with intent-dependent probabilities. For example, *Price Comparison*
  often brings price and competitor objections.
- **Readiness** comes from a transparent scoring rule (`readiness_from_components`), plus random noise:
  - It starts from a base value for the intent.
  - It adds points for commitment, demo or pricing requests, and a stated budget or timeline.
  - It subtracts points for unresolved objections, hesitation and disengagement.
  - It shifts slightly with the lead status and the number of earlier calls.
- Thresholds: ≥ 0.62 → High, ≥ 0.40 → Medium, otherwise Low. Very short or unclear conversations → Insufficient
  Information.

> **Important:** this rule is an *assumption of the dataset*. The model learns this rule, not how real customers
> behave.

**How speech-recognition damage is simulated.**
- About 55% of transcripts get an error level between 5% and 60%: words are dropped or mangled, and `[inaudible]`
  markers are inserted.
- 15% are truncated to 30–70% of their turns.
- 10% lose their speaker labels.
- Metadata fields are removed or contradicted at random.

The known damage gives each sample its reliability targets.

### 9.2 Audio

- **600 crops** of the two sample recordings in `samples/recordings/`, each 8–120 seconds long.
- 80% have added noise at −5 to 30 dB SNR (white, pink or babble). 50% are band-limited to 300–3,400 Hz. 15% are
  clipped.
- 25% of conversations have **no audio**, to teach the model to handle a missing recording.
- Each conversation is paired with a crop of similar quality, because noisy audio usually comes with a worse
  transcript.

Audio content is **not** linked to the labels. The model can only learn audio *quality* from it, and the results
confirm this: the audio fusion weight is about 1%.

---

## 10. Training procedure

| Setting | Value |
| --- | --- |
| Loss | Cross-entropy (intent, readiness) + binary cross-entropy (objections, cues) + squared error (readiness score). For models with reliability, also squared error between the estimated and the known reliability. |
| Optimizer | AdamW, learning rate 0.003, weight decay 0.00001 |
| Batch size / epochs | 64 / 12 |
| Checkpoint selection | Lowest validation task loss, using the same criterion for all six variants |
| Calibration | Temperature scaling, searched from 0.5 to 3.0 on validation data (RA-CMF: 1.45) |
| Vocabulary for the unfamiliar-word signal | Words seen at least 3 times in training (1,816 words) |
| Hardware / time | 4-core CPU, no GPU: about 12 minutes for all six variants plus evaluation |
| Seed | A single fixed seed; the run is reproducible |

Outputs in `ra-cmf/artifacts/`:

| File | Contents |
| --- | --- |
| `ra_cmf.pt` | Weights of the proposed model (25 MB) |
| `meta.json` | Version, training date, data description, notice, temperature, review threshold, audio normalisation, vocabulary, labels, summary of test results |
| `evaluation-results.json` | All 9 experiments in LeadFlow's results format, ready to upload |

---

## 11. Results and what they mean

These numbers come from the **synthetic test set**: 2,000 conversations, and 1,000 for each robustness set. The task
is 4-class lead readiness. Macro-F1 runs from 0 to 1, and higher is better. ECE and Brier score measure calibration,
and lower is better.

| Model | Readiness macro-F1 | Intent macro-F1 | ECE ↓ | Brier ↓ | Flagged for review | Mean α (audio / text / context) |
| --- | --- | --- | --- | --- | --- | --- |
| **RA-CMF (proposed)** | 0.654 | 0.942 | 0.035 | 0.148 | 26% | 0.01 / 0.82 / 0.17 |
| Text-only baseline | 0.726 | 0.944 | 0.030 | 0.161 | 14% | – |
| Audio-only baseline | 0.156 | 0.087 | 0.030 | 0.354 | 100% | – |
| Conventional fusion | 0.689 | 0.930 | 0.023 | 0.148 | 10% | – |
| Ablation: no reliability | **0.761** | 0.945 | 0.021 | 0.142 | 9% | 0.01 / 0.85 / 0.14 |
| Ablation: no context | 0.681 | 0.945 | 0.025 | 0.151 | 27% | 0.03 / 0.97 / 0.00 |

| Robustness test | RA-CMF F1 | Text-only F1 | RA-CMF ECE | Text-only ECE |
| --- | --- | --- | --- | --- |
| Noisy transcripts (35–70% error level) | 0.609 | 0.659 | 0.084 | 0.072 |
| Incomplete transcripts (all truncated) | 0.530 | 0.571 | 0.091 | 0.071 |
| Code-switched only | 0.670 | 0.726 | 0.029 | 0.042 |

RA-CMF readiness macro-F1 per language: English 0.650, Hindi 0.690, Marathi 0.614, Hindi-English 0.639,
Marathi-English 0.666.

Efficiency: about 1 ms per prediction on CPU, excluding audio decoding, and 25 MB of model weights.

### Interpretation

- **The hypothesis is not supported on this benchmark.**
  - The full RA-CMF scores below the text-only baseline and below its own "no reliability" ablation, including on the
    noisy and truncated test sets.
  - The best model here is gated fusion *without* the reliability pathway.
  - This is a legitimate research outcome. The method has to be tested, not assumed.
- **Audio contributes almost nothing** (α_audio ≈ 0.01), as expected: the synthetic audio carries no task
  information.
- **Intent is easy on this data** (≈ 0.94 for all text-based models), because the templated phrasing is distinctive.
- **Possible reasons to investigate:**
  - The reliability pathway adds capacity that a small synthetic dataset does not support.
  - The reliability signals are fed into the prediction heads as well as the gate.
  - Single-seed differences of a few points may not be statistically significant.

### What these numbers can and cannot say

- ✅ They compare architectures fairly **on the same synthetic task**.
- ❌ They say **nothing** about accuracy on real customer calls.
- ❌ They are not conversion predictions. No outcome data exists, so ROC-AUC and PR-AUC are not reported.

---

## 12. How to run it

### 12.1 Prerequisites

- **Python 3.10 or newer** with `venv` (tested with 3.12).
- **ffmpeg** on the system path (`sudo apt install ffmpeg` on Ubuntu/Debian).
- About **1.2 GB** of disk space for the Python environment (CPU PyTorch). No GPU is needed.
- LeadFlow itself set up as described in the main [README](../README.md).

### 12.2 One-time setup

From the LeadFlow folder:

```bash
npm run ra-cmf:setup
```

This creates `ra-cmf/.venv` and installs the pinned packages from `ra-cmf/requirements.txt`. Trained weights are
already in `ra-cmf/artifacts/`, so training is optional.

### 12.3 Start the service

```bash
npm run ra-cmf
```

The service listens on `http://127.0.0.1:8000`. Keep it running in its own terminal, next to `npm run dev`. To check
it:

```bash
curl http://127.0.0.1:8000/health
# {"status":"ok","model_version":"ra-cmf-0.1.0-synthetic","notice":"Research prototype trained on synthetic ..."}
```

### 12.4 Connect LeadFlow

In LeadFlow's `.env`:

```env
RA_CMF_INFERENCE_URL=http://127.0.0.1:8000
```

**Restart LeadFlow** (`npm run dev`) after changing `.env`. On the Research page, *Integration status* should read
**Connected (version ra-cmf-0.1.0-synthetic)**.

### 12.5 Retrain (optional)

```bash
npm run ra-cmf:train
```

This takes about 12 minutes on a 4-core CPU. It overwrites `ra-cmf/artifacts/`. Restart the service afterwards
(`npm run ra-cmf`) so it loads the new weights. For a quick check of the pipeline (about 3 minutes, smaller data, not
for real results):

```bash
cd ra-cmf && .venv/bin/python -m ra_cmf.train --fast
```

### 12.6 Settings

| Setting | Where | Default | Purpose |
| --- | --- | --- | --- |
| `RA_CMF_INFERENCE_URL` | LeadFlow `.env` | empty (disabled) | Address of the service |
| `RA_CMF_HOST` | service environment | `127.0.0.1` | Interface the service listens on. Keep it local. |
| `RA_CMF_PORT` | service environment | `8000` | Port |
| `RA_CMF_AUDIO_ROOT` | service environment | LeadFlow's `storage/` | Only audio files inside this folder are read |
| `RA_CMF_ARTIFACTS` | service environment | `ra-cmf/artifacts` | Where the weights and metadata are loaded from |

### 12.7 npm scripts

| Command | What it does |
| --- | --- |
| `npm run ra-cmf:setup` | Create the Python environment and install dependencies |
| `npm run ra-cmf` | Start the inference service |
| `npm run ra-cmf:train` | Train all variants, evaluate, write the artifacts |

---

## 13. How to use it in LeadFlow

### Run RA-CMF on a call

1. Open **Calls** and choose a call that has a recording, a transcript, or both.
2. Open the **Research model** tab.
3. Click **Run RA-CMF**. The result appears in about a second. **Run again** creates a new, separately stored run.

### Read the result

| Section | What it shows | How to read it |
| --- | --- | --- |
| Notice (amber) | "Research prototype trained on synthetic conversations…" | Always shown: the predictions are not validated |
| **Lead readiness** | 0–100 score with High / Medium / Low / Insufficient Information | A heuristic estimate, not a conversion probability |
| **Customer intent** | Most likely intent and its probability | |
| **Uncertainty** | 0–100% and *Needs human review* or *Confident* | Treat flagged calls with extra care |
| **Reliability and fusion** | For audio, transcript and context: reliability r and weight α, plus a stacked α bar | Shows what the model trusted. "No recording" means the audio was left out. |
| **Prediction heads** | Top 4 intents with probabilities; objections and engagement cues above 50% | |
| **Input signals** | Detected language, audio SNR, speech activity, audio length, transcript size, unfamiliar-word rate | A high unfamiliar-word rate means the call differs from the training data |
| Footer | Model version, time of the run, model time in ms, number of stored runs | |

### Research page

- **Integration status** (section 10) shows *Connected (version …)* or *Model not connected*, and has a *Check again*
  button.
- **Evaluation results** (section 8): an admin can upload `ra-cmf/artifacts/evaluation-results.json`. The dashboard
  then shows F1, per-language F1, calibration, risk-coverage curves, confusion matrices and efficiency for all nine
  experiments. The file's description states clearly that the data is synthetic. Uploading is a deliberate choice, so
  it is not done automatically.
- **Settings → AI** shows whether the RA-CMF service is configured.

### What RA-CMF never does

It never changes a lead's status or readiness, creates follow-ups or contacts customers. It also never mixes its
results into the LeadFlow AI analysis.

---

## 14. Using the API directly

The full contract is in [`RA-CMF-INTEGRATION.md`](RA-CMF-INTEGRATION.md). Here is a short example:

```bash
curl -s -X POST http://127.0.0.1:8000/predict \
  -H 'Content-Type: application/json' \
  -d '{
    "call_id": "example",
    "audio": null,
    "transcript": {
      "text": "Agent: Namaste, main LeadFlow se Neha bol rahi hoon.\nCustomer: Haan ji. Price thoda zyada lag raha hai, demo dikha sakte hain?",
      "language": "Hindi-English",
      "source": "AUTOMATIC",
      "asr_confidence": null
    },
    "context": { "lead_status": "INTERESTED", "previous_calls": 1, "call_duration_seconds": 120, "call_language": "HINDI_ENGLISH" }
  }'
```

Actual response from `ra-cmf-0.1.0-synthetic`, with intent probabilities shortened:

```json
{
  "model_version": "ra-cmf-0.1.0-synthetic",
  "predictions": {
    "intent": { "label": "Interested", "probabilities": { "Interested": 0.9504, "Purchase Consideration": 0.0349, "Price Comparison": 0.0077, "…": 0 } },
    "objections": [],
    "engagement_cues": [
      { "cue": "committed_next_step", "probability": 0.8721 },
      { "cue": "requested_pricing", "probability": 0.7717 },
      { "cue": "requested_demo", "probability": 0.5202 }
    ],
    "readiness": { "label": "High", "score": 0.8019, "probabilities": { "High": 0.9726, "Medium": 0.0264, "Low": 0.0008, "Insufficient Information": 0.0002 } }
  },
  "reliability": { "audio": null, "text": 0.7552, "context": 0.9327, "language_id": 0.8023 },
  "fusion_weights": { "audio": 0.0, "text": 0.8238, "context": 0.1762 },
  "uncertainty": { "score": 0.1395, "requires_review": true, "method": "temperature-scaled entropy + text reliability" },
  "signals": { "language": { "code": "hi-en", "confidence": 0.7302 }, "audio": null, "transcript": { "words": 20, "turns": 2, "out_of_vocabulary_rate": 0.0 } },
  "warnings": ["Very short conversation: the prediction is not reliable and needs human review."],
  "notice": "Research prototype trained on synthetic conversations. Not validated on real customer calls.",
  "latency_ms": 71
}
```

This example shows both the format and the prototype's weaknesses:

- The customer's price complaint ("price thoda zyada lag raha hai") was **not** detected as an objection.
- A next-step commitment that was never said was reported.
- The model is very confident (High at 97%, uncertainty 0.14).

The short-call guardrail still flags the call for human review, which is the intended safety net.

Errors use the form `{ "error": { "code": "…", "message": "…" } }`:

| Code | Meaning |
| --- | --- |
| `NO_INPUT` (422) | Neither a transcript nor a readable recording was given |
| `INVALID_REQUEST` (422) | A field is invalid. Only the field names are returned, never the content. |

Within LeadFlow the same work goes through `POST /api/calls/:id/ra-cmf` (run) and `GET /api/calls/:id/ra-cmf` (stored
runs). Both need a signed-in user who can see the call, and runs are limited to 12 per minute per user.

---

## 15. Privacy, security and responsible use

| Area | What is done |
| --- | --- |
| **Location** | Everything runs on your own machine. The service binds to `127.0.0.1` only, and nothing is sent to an outside service. |
| **Logging** | Transcripts and audio are never logged. The service logs only "predict ok", the latency and whether audio was used. LeadFlow logs only IDs and error codes. |
| **File access** | The service reads audio only inside `RA_CMF_AUDIO_ROOT` (LeadFlow's `storage/`). Paths are fully resolved first, so `../` tricks and symlinks out of the folder are refused. Files over 100 MB are refused. |
| **Input limits** | Transcript ≤ 200,000 characters; numeric fields range-checked; invalid requests rejected without echoing the content |
| **Stored data** | The `LeadScore` explanation holds the predictions, reliability, weights, uncertainty, measured signals, warnings and the call ID. It holds no transcript text. |
| **Access** | Only signed-in users who can see the call can run or read its predictions. Organizations stay isolated. |
| **No automatic actions** | RA-CMF never changes leads, follow-ups or statuses, and never contacts anyone |
| **No psychological inference** | The audio branch measures signal quality only, never emotions, stress or personality |
| **Honest labelling** | Every prediction shows the synthetic-data notice, and the model version says `synthetic` |
| **Consent** | Recordings in LeadFlow already require recording consent before upload. Any future real training data must be consented and annotated under a written label guide. |

---

## 16. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Tab says *The RA-CMF service is not connected* | `RA_CMF_INFERENCE_URL` is empty | Set it in `.env` and restart LeadFlow |
| Research page: *service is not reachable* | The service is not running | Run `npm run ra-cmf` and keep it running |
| `npm run ra-cmf` fails with `.venv/bin/python: not found` | Setup was not done | Run `npm run ra-cmf:setup` |
| `Address already in use` on port 8000 | Another process uses the port | Stop it, or start with `RA_CMF_PORT=8001 npm run ra-cmf` and update the URL |
| Warning *the recording could not be read* | The file is outside `RA_CMF_AUDIO_ROOT`, missing or too large | Keep recordings in LeadFlow's `storage/`, or set `RA_CMF_AUDIO_ROOT` |
| Warning *could not be decoded* | ffmpeg is missing or the file is damaged | Install ffmpeg; check the file |
| *Needs human review* on almost every real call | Real transcripts contain many words not seen in synthetic training (a high unfamiliar-word rate) | Expected for this prototype: the flag is working as intended |
| New weights not used after retraining | The service loads weights only at startup | Restart `npm run ra-cmf` |
| *Too many RA-CMF requests* | More than 12 runs per minute | Wait a minute |

---

## 17. Limitations and next steps

### Current limitations

1. **Synthetic training data.** The model learned the phrase banks and the readiness rule, not real customers.
2. **Out-of-distribution real calls.** Real conversations use far more varied language, so predictions on them are
   weak, and objections in real calls are often not detected.
3. **Audio carries quality, not meaning.** Only two source recordings feed the audio branch.
4. **Overconfidence on short calls.** This is handled by the review guardrail, not fixed in the model.
5. **Single training seed.** Small differences between models may not be significant.
6. **No speech-recognition metrics.** The model does not run speech recognition, so word and character error rates
   are not reported.

### Path from prototype to a validated model

1. **Collect real data.** Consented recordings in English, Hindi, Marathi and code-mixed speech, with a written label
   guide, at least two annotators and a measure of their agreement (for example Cohen's kappa).
2. **Split without leakage.** Separate training and test data by speaker and customer, and keep a held-out test set.
3. **Retrain.** Use the same pipeline, replacing or adding to `synth.py` with a loader for the real data. Consider
   pretrained multilingual text and speech encoders in place of the hashed text features and handcrafted audio
   features.
4. **Repeat the experiments** with several seeds and confidence intervals, then upload the results to the Research
   dashboard.
5. **Revisit the design** if the reliability pathway still does not help. For example, feed reliability only to the
   gate, or train the reliability estimator separately.
6. **Deploy the new model** behind the same `/health` and `/predict` contract. LeadFlow needs no code change.

---

## 18. File reference

| Path | Purpose |
| --- | --- |
| `ra-cmf/ra_cmf/labels.py` | Label sets shared with LeadFlow |
| `ra-cmf/ra_cmf/synth.py` | Synthetic multilingual conversation generator and readiness rule |
| `ra-cmf/ra_cmf/audio.py` | ffmpeg decoding, 16 audio features, augmentation (audio bank) |
| `ra-cmf/ra_cmf/features.py` | Text hashing, speaker parsing, language ID, context vector, reliability signals |
| `ra-cmf/ra_cmf/pipeline.py` | Shared encoding for training and serving; uncertainty formula |
| `ra-cmf/ra_cmf/model.py` | The RA-CMF network and its 5 comparison variants |
| `ra-cmf/ra_cmf/train.py` | Training, calibration, evaluation, results file |
| `ra-cmf/ra_cmf/serve.py` | FastAPI inference service (`/health`, `/predict`) |
| `ra-cmf/artifacts/` | `ra_cmf.pt`, `meta.json`, `evaluation-results.json` |
| `ra-cmf/requirements.txt` | Pinned Python dependencies |
| `ra-cmf/README.md` | Developer quick reference |
| `src/services/ra-cmf.service.js` | LeadFlow client: health, predict, run and store, list |
| `src/lib/validation/ra-cmf.js` | Schema that every service response must pass |
| `src/app/api/calls/[id]/ra-cmf/route.js` | LeadFlow API for running and listing predictions |
| `src/components/research/ra-cmf-panel.jsx` | The *Research model* tab |
| `src/app/(dashboard)/research/page.jsx` | Research page (status, lanes, results dashboard) |
| `docs/RA-CMF-INTEGRATION.md` | HTTP contract between LeadFlow and the service |
| `docs/research-results-template.json` | Format of evaluation-results files |

---

## 19. Glossary

| Term | Meaning |
| --- | --- |
| **Modality** | One kind of input: audio, text (transcript) or context |
| **Fusion** | Combining several modalities into one representation |
| **Fusion weight (α)** | How much the model relied on each modality for this call; the weights sum to 1 |
| **Reliability (r)** | The model's estimate (0–1) of how trustworthy an input is for this call |
| **ASR** | Automatic speech recognition: turning audio into a transcript |
| **SNR** | Signal-to-noise ratio, in dB: how much louder speech is than the background. Higher is cleaner. |
| **Code-switching / code-mixing** | Switching between languages within a conversation or sentence, as in Hinglish |
| **Baseline** | A simpler model used for comparison |
| **Ablation** | The proposed model with one component removed, to measure that component's effect |
| **Macro-F1** | The average F1 score over all classes, treating each class equally (0–1, higher is better) |
| **ECE** | Expected calibration error: how far stated confidence is from actual accuracy (lower is better) |
| **Brier score** | Squared error of the predicted probabilities (here divided by 2, so 0–1; lower is better) |
| **Temperature scaling** | Dividing a model's scores by a fitted constant so its probabilities are better calibrated |
| **Risk-coverage curve** | The error rate when only the most confident X% of predictions are kept |
| **Out-of-vocabulary (unfamiliar) words** | Words the model never saw in training; a high share means the input differs from the training data |
| **Synthetic data** | Data generated by a program, not collected from real calls |
| **Hashed features / EmbeddingBag** | Words and word pieces mapped by a hash function to rows of a learned table whose vectors are averaged (the fastText approach) |
