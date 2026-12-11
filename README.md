# LeadFlow

LeadFlow is an AI-assisted CRM for sales teams that work in **English, Hindi, Marathi and code-switched (Hinglish) conversations**. It manages leads, calls, transcripts and follow-ups, and uses Google Gemini to analyse sales conversations with evidence quotes that are verified against the transcript. A research section covers **RA-CMF** (Reliability-Aware Contextual Multimodal Fusion), with a working PyTorch prototype in `ra-cmf/` (trained on synthetic conversations) that can be run on any call.

Built with Next.js 16 (App Router, JavaScript), Tailwind CSS v4, shadcn/ui, Prisma 6 on MongoDB Atlas and Auth.js v5. In the app, all AI features appear as **LeadFlow AI**; this README names the underlying services only because you need them for setup.

---

## 1. Requirements

- Node.js 20.9 or newer (`node -v`)
- A MongoDB Atlas cluster (the free M0 tier works)
- A Gemini API key from https://aistudio.google.com/apikey (primary AI engine)
- A Groq API key from https://console.groq.com/keys (fast transcription and backup AI engine)

Both keys are optional individually (one is enough for AI features), but use both for the best experience. Everything except AI features works without either.

## 2. Setup

```bash
npm install
```

### Credentials (`.env`)

A `.env` file already exists in the project root with a generated `NEXTAUTH_SECRET`. If it is missing, copy the template: `cp .env.example .env`, then generate a secret with `npx auth secret`.

Open `.env` and fill in:

| Variable | What to put |
|---|---|
| `MONGODB_URI` | Your Atlas connection string, **including the database name**, e.g. `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/leadflow?retryWrites=true&w=majority`. URL-encode special characters in the password (`@` → `%40`, `#` → `%23`, …). In Atlas, also allow your IP under *Network Access*. |
| `GEMINI_API_KEY` | Your Gemini API key (primary AI engine). |
| `GROQ_API_KEY` | Your Groq API key: fast automatic transcription (Whisper large-v3) and the backup engine for analysis and the assistant. |
| `GEMINI_MODEL` | Defaults to `gemini-3.8-flash`. Change it if your key does not have access to that model (admins can check it with **Settings → AI & integrations → Test AI connection**). |

Both keys are read only on the server. They are never sent to the browser or written to logs. `.env` is git-ignored.

### Create the collections and indexes

```bash
npm run db:push
```

Prisma may print a banner suggesting an upgrade to Prisma 7. Ignore it: this project is pinned to Prisma 6, which is the line with MongoDB support it was built and tested on.

### Optional: load sample data

```bash
npm run seed        # creates a "[Sample] LeadFlow Demo" organization
npm run seed:clear  # removes it again
```

| Account | Role | Password |
|---|---|---|
| `admin@leadflow.demo` | Admin | `LeadFlowDemo#2026` |
| `rep@leadflow.demo` | Sales rep | `LeadFlowDemo#2026` |

The sample data has 25 leads, 24 calls, 8 transcripts (English, Hindi, Marathi, Hinglish) and 20 follow-ups. It contains **no AI analyses and no research results**: those are only created when you press *Analyze* or upload a results file. Admins can also delete sample data from *Settings → Data*.

Alternatively, open `/register` to create your own organization; the first user becomes its admin.

### Run

```bash
npm run dev          # development, http://localhost:3000
npm run build && npm start   # production
```

## 3. Features

- **Leads**: list with search, filters, sorting, bulk assign/status/delete, duplicate detection, CSV export, CSV/XLSX import wizard (column mapping, preview, duplicate handling, rejected-rows download). A template is at `public/templates/leads-template.csv`.
- **Calls**: call log and recording upload (consent required; extension, MIME type, magic bytes and size are checked). **Every recording is transcribed automatically** as soon as the upload finishes; transcripts cannot be typed or pasted. Reps can correct recognition errors afterwards (tracked as *Corrected by …*), re-transcribe, or retry a failed transcription.
- **AI analysis** (button-triggered only): intent, readiness score, requirements, objections, engagement indicators, next best action. Every evidence quote is checked against the transcript and marked *verified* or *not found*. Short or low-confidence results are flagged for human review. Results are cached by transcript hash. The AI never changes a lead's status, deletes data or contacts customers.
- **AI Insights**: an organization-wide table of analyses with filters, KPIs and a "leads to prioritise" list.
- **Assistant**: chat about a selected lead using its CRM data and latest transcript; it can draft follow-up messages (clearly labelled as drafts) and suggest follow-ups that you create with one click.
- **Follow-ups**: list and week views, overdue tracking, notifications.
- **Analytics**: lead growth, funnel, sources, rep performance, call and AI metrics, with CSV export.
- **Research (RA-CMF)**: architecture diagram, experiment tracker, results-file upload (`docs/research-results-template.json`), charts built only from uploaded results, integration status of the model service (`docs/RA-CMF-INTEGRATION.md`). Each call has a **Research model** tab that runs the RA-CMF prototype and shows its prediction, per-modality reliability, fusion weights and uncertainty – separately from the LeadFlow AI analysis.
- **Roles**: admins see everything in their organization; sales reps see leads assigned to them plus unassigned leads. Organizations are fully isolated.

## 4. Automatic transcription (speech-to-text)

When a recording is uploaded, LeadFlow transcribes it on the server right after the upload response is sent, and the call page updates when the transcript is ready. Choose the first-choice engine with `STT_PROVIDER` in `.env`:

| Value | Behaviour |
|---|---|
| `groq` (default when `GROQ_API_KEY` is set) | Whisper large-v3 on Groq: **a few seconds per call**. A quick AI pass then labels each segment *Agent* or *Customer* without changing the words. Handles English, Hindi, Marathi and code-mixed speech (the call's language setting is used as a hint). |
| `gemini` | Gemini audio understanding: slower (often 20–60 s per call). |
| `sarvam` | Sarvam AI `saaras:v4` (code-mix mode). Needs `SARVAM_API_KEY`. Its REST API accepts **at most 30 seconds** of audio. |

If the first-choice engine fails (quota, outage, timeout), the other of `groq` / `gemini` is tried automatically. If all fail, the call shows the reason and a **Retry transcription** button.

## AI analysis and the assistant: primary and backup engine

Analysis and the assistant use Gemini (`GEMINI_MODEL`, then `GEMINI_FALLBACK_MODEL` if set). If Gemini is rate-limited, overloaded, times out or is misconfigured, the same request is sent to Groq (`GROQ_MODEL`, default `openai/gpt-oss-120b`) automatically. Users only ever see "LeadFlow AI"; which engine answered is never shown (it is stored internally for research traceability).

## RA-CMF research model (optional)

`ra-cmf/` is a Python/PyTorch service implementing the RA-CMF architecture (audio, transcript and context encoders, reliability estimation, gated fusion, prediction heads). It needs `python3` and `ffmpeg`; no GPU.

```bash
npm run ra-cmf:setup   # once: creates ra-cmf/.venv with CPU PyTorch
npm run ra-cmf         # serves on http://127.0.0.1:8000 – keep it running next to `npm run dev`
npm run ra-cmf:train   # optional: retrain (about 10 minutes on a 4-core CPU)
```

Set `RA_CMF_INFERENCE_URL=http://127.0.0.1:8000` in `.env`. The model is trained on **synthetic** template-generated conversations, so its predictions demonstrate the architecture and are not validated on real calls; see the full guide [`docs/RA-CMF.md`](docs/RA-CMF.md) and [`ra-cmf/README.md`](ra-cmf/README.md).

## 5. Other settings

| Variable | Default | Purpose |
|---|---|---|
| `GROQ_MODEL` | openai/gpt-oss-120b | Backup engine model for analysis and the assistant. |
| `GROQ_STT_MODEL` | whisper-large-v3 | Transcription model (`whisper-large-v3-turbo` is cheaper and slightly less accurate). |
| `GROQ_BASE_URL` | empty | Route Groq calls through a proxy or gateway. |
| `GEMINI_FALLBACK_MODEL` | empty | Model to retry with when `GEMINI_MODEL` hits its free-tier quota (quotas are per model, e.g. 20 requests/day). |
| `GEMINI_TEMPERATURE` | 0.2 | Analysis temperature (the assistant uses at least 0.4). |
| `GEMINI_SIMULATE_RATE_LIMIT` | false | Make every Gemini call fail with a simulated 429, to preview the rate-limit UI. |
| `GEMINI_BASE_URL` | empty | Route Gemini calls through a proxy or gateway. |
| `MAX_RECORDING_MB` | 20 | Recording upload limit. |
| `MAX_IMPORT_MB` | 5 | Import file limit. |
| `RA_CMF_INFERENCE_URL` | empty | Base URL of the RA-CMF inference service (`http://127.0.0.1:8000` for `npm run ra-cmf`). Empty disables it. |
| `NEXTAUTH_URL` | http://localhost:3000 | Public URL of the app. |

## 6. Known limitations

- **No telephony.** Calls are logged manually and recordings are uploaded; LeadFlow does not place or record calls.
- **Local file storage.** Recordings are saved under `storage/recordings/` on the server's disk (behind a storage interface, so a cloud store can be added later). They are not shared between multiple servers.
- **In-memory rate limits** (login 8 per 10 min, AI 12/min and transcription 6/min per user). They reset when the server restarts and are per process.
- **Free-tier quotas are small.** Gemini allows about 20 requests per day per model; Groq allows 20 transcriptions per minute and 2,000 per day, plus 7,200 seconds of audio per hour. Every recording uses one transcription and one labelling request, and each analysis uses one or two. Automatic transcription runs in the server process: if the server restarts mid-transcription, use *Retry transcription*.
- **Speaker labels are inferred** from the conversation's content (Whisper does not separate voices), so an occasional segment may be attributed to the wrong speaker; reps can correct it.
- **Sarvam** transcription is limited to 30-second clips by its synchronous REST API.
- **Sample data** (`npm run seed`) includes typed transcripts without recordings so analysis can be tried immediately; they are labelled *Manual*. New transcripts can only come from recordings.
- **RA-CMF is a prototype trained on synthetic data.** No consented, annotated corpus of real calls exists yet, so the model learns from template-generated conversations (labels correct by construction) and audio crops of the two sample recordings. Its audio branch measures signal quality only. Its evaluation numbers (`ra-cmf/artifacts/evaluation-results.json`) describe the synthetic test set, not real customers. The research dashboard shows only results files that an admin uploads, and outcome-prediction metrics are only accepted when the file states the data has real outcome labels.
- **AI output can be wrong.** Scores are heuristic estimates from one conversation, not conversion probabilities. Unverified quotes and low-confidence results are flagged for review.
- **Dev-server note:** Next.js 16 `next dev` can occasionally leave a streamed page response open on its very first compile. Reloading fixes it; production builds are not affected.
- `npm audit` reports advisories in transitive dependencies. The `unzipper`, `glob` and `uuid` ones come from `exceljs`: the Zip Slip issue is in its streaming reader, which LeadFlow does not use (imports are parsed in memory with `workbook.xlsx.load` and nothing is extracted to disk). The `effect` and `deepmerge-ts` ones come from the Prisma CLI tooling, not from the runtime client. `npm audit fix --force` would downgrade both packages to breaking versions, so it was not applied.

## 7. Project layout

```
src/app/            routes (App Router): (auth), (dashboard), api/
src/components/     UI components (ui/ = shadcn primitives)
src/services/       business logic: leads, calls, AI analysis, STT, import, research
src/lib/            env, auth, Prisma client, AI engines (llm.js → gemini.js / groq.js), validation (zod), permissions
prisma/             schema.prisma and seed.mjs
docs/               RA-CMF integration contract and results-file template
ra-cmf/             RA-CMF research model: Python/PyTorch training and inference service
storage/recordings/ uploaded recordings (git-ignored)
```
