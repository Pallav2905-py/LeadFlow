import { AlertTriangle, ArrowRight, AudioLines, Bot, Brain, FileText, FlaskConical, Languages, MessagesSquare } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/shared/status-badge";
import { SectionNav } from "@/components/research/section-nav";
import { ArchitectureDiagram } from "@/components/research/architecture-diagram";
import { ExperimentsTable } from "@/components/research/experiments-table";
import { ResultsDashboard } from "@/components/research/results-dashboard";
import { ResultsUpload } from "@/components/research/results-upload";
import { IntegrationStatus } from "@/components/research/integration-status";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { listExperiments, listResults } from "@/services/research.service";
import { healthCheck } from "@/services/ra-cmf.service";

export const metadata = { title: "Research · RA-CMF" };

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "question", label: "Question & hypothesis" },
  { id: "architecture", label: "Architecture" },
  { id: "fusion", label: "Fusion formulation" },
  { id: "modalities", label: "Modalities & reliability" },
  { id: "dataset", label: "Dataset & annotation" },
  { id: "experiments", label: "Experiment plan" },
  { id: "results", label: "Evaluation results" },
  { id: "ethics", label: "Ethics" },
  { id: "integration", label: "Integration status" },
];

function Section({ id, number, title, children, description }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <span className="text-sm font-medium text-muted-foreground tabular-nums">{number}.</span> {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Lane({ title, tone, steps, note }) {
  return (
    <div className={tone === "live" ? "space-y-3 rounded-xl border border-indigo-200 bg-ai-soft/40 p-4" : "space-y-3 rounded-xl border border-dashed border-slate-300 bg-white p-4"}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{title}</p>
        {tone === "live" ? <Badge tone="indigo">In LeadFlow today</Badge> : <Badge tone="dashed">Not connected</Badge>}
      </div>
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className="rounded-md bg-white px-2 py-1 ring-1 ring-border">{s}</span>
            {i < steps.length - 1 && <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

const MODALITIES = [
  {
    icon: AudioLines,
    title: "Audio",
    signal: "Audio quality, signal-to-noise ratio, clipping, silence ratio",
    risks: "Background noise, poor phone lines, overlapping speakers, very short calls.",
    estimate: "Signal-level measurements (e.g. estimated SNR) plus a learned quality score from the audio encoder.",
  },
  {
    icon: FileText,
    title: "Text (transcript)",
    signal: "ASR confidence, transcript completeness, share of [inaudible] segments",
    risks: "Recognition errors, missing segments, wrong script, manual transcripts that summarise instead of quoting.",
    estimate: "Word-level ASR confidence where available, coverage of the audio duration, edit rate after human correction.",
  },
  {
    icon: MessagesSquare,
    title: "Context",
    signal: "Conversation length, speaker coverage, availability of earlier calls",
    risks: "First calls with no history, one-sided recordings, calls cut short.",
    estimate: "Number of turns and speakers, how much of the call each speaker covers, history length.",
  },
  {
    icon: Languages,
    title: "Language identification",
    signal: "Language-ID confidence, code-switching rate",
    risks: "Hindi–English and Marathi–English switching mid-sentence; Hindi and Marathi share the Devanagari script.",
    estimate: "Confidence from a language-ID model per segment and the proportion of switched segments.",
  },
];

export default async function ResearchPage() {
  const user = await requirePageUser();
  const admin = isAdmin(user);
  const [experiments, results, status] = await Promise.all([listExperiments(user), listResults(user), healthCheck()]);
  const resultCounts = results.reduce((acc, r) => ({ ...acc, [r.experimentId]: (acc[r.experimentId] ?? 0) + 1 }), {});

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            Research · RA-CMF
            {status.connected ? (
              <Badge tone="green">Prototype model connected{status.modelVersion ? ` · ${status.modelVersion}` : ""}</Badge>
            ) : (
              <Badge tone="amber" icon={FlaskConical}>
                Research prototype – model service not connected
              </Badge>
            )}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Reliability-Aware Contextual Multimodal Fusion: the team&apos;s research direction for robust, multilingual sales-conversation understanding.
            A PyTorch prototype is included in <code className="rounded bg-subtle px-1 text-xs">ra-cmf/</code> and connected through an HTTP inference
            service. It is currently trained on synthetic conversations; real, consented and annotated calls are needed before any claim about real performance.
          </p>
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-[200px_minmax(0,1fr)]">
        <SectionNav sections={SECTIONS} />
        <div className="min-w-0 space-y-12">
          <Section id="overview" number={1} title="Overview">
            <Card className="gap-4 px-5 py-5">
              <p className="text-sm leading-relaxed text-slate-700">
                Sales calls in India are noisy, multilingual and often code-switched. A model that reads only the transcript fails when speech
                recognition makes mistakes; a model that listens only to audio fails on poor phone lines. RA-CMF studies whether a model can
                <span className="font-medium"> estimate how reliable each input is for a given call</span> and rely more on the trustworthy sources.
              </p>
              <ul className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  "Noisy audio and poor phone lines",
                  "Speech-recognition (ASR) errors",
                  "Incomplete or partial transcripts",
                  "Uncertain language identification in code-switched speech",
                  "Insufficient conversation context (first calls, short calls)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
            </Card>
            <div className="grid gap-4 lg:grid-cols-2">
              <Lane
                title="LeadFlow AI conversation analysis (current)"
                tone="live"
                steps={["Transcript", "LLM prompt", "Structured JSON", "Evidence check", "Heuristic readiness"]}
                note="A general-purpose LLM with a prompt. It does not implement RA-CMF and does not use audio or reliability estimates. Scores are stored as LLM heuristic LeadScores."
              />
              <Lane
                title="RA-CMF model (research prototype)"
                tone={status.connected ? "live" : "future"}
                steps={["Audio + transcript + context", "Encoders", "Reliability estimation", "Adaptive fusion", "Calibrated predictions"]}
                note="A PyTorch multimodal model (ra-cmf/ in this repository), trained so far on synthetic conversations. Run it from the Research model tab of a call. Its predictions are stored separately (LeadScore source RA_CMF) and shown next to – never mixed with – the LLM results."
              />
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700 ring-1 ring-slate-200">
              <Brain className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden="true" />
              Novelty has to be established through a literature review and experiments – not merely because the model uses fusion, attention or
              pretrained encoders.
            </p>
          </Section>

          <Section id="question" number={2} title="Research question and hypothesis">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="gap-2 px-5 py-5">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Research question</p>
                <p className="text-sm leading-relaxed text-slate-800">
                  Does reliability-aware, context-sensitive fusion of audio and multilingual transcript information improve the robustness of
                  sales-conversation classification compared with unimodal and conventional multimodal baselines, especially when one or more input
                  sources are noisy or incomplete?
                </p>
              </Card>
              <Card className="gap-2 px-5 py-5">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Hypothesis</p>
                <p className="text-sm leading-relaxed text-slate-800">
                  A fusion method that explicitly uses estimated modality reliability and conversation context may be more robust than one that
                  ignores source quality.
                </p>
                <p className="text-xs text-muted-foreground">This must be tested; an improvement is not assumed.</p>
              </Card>
            </div>
          </Section>

          <Section id="architecture" number={3} title="Architecture" description="Planned design. Click a block for details or a step to highlight it.">
            <ArchitectureDiagram />
          </Section>

          <Section id="fusion" number={4} title="Fusion formulation" description="Conceptual formulation – the final network, losses and training are decided through experiments.">
            <Card className="gap-5 px-5 py-5">
              <div className="space-y-3 rounded-lg bg-subtle/60 px-5 py-4 text-center font-serif text-lg text-slate-900">
                <p>
                  α = softmax( g( A, T, C, R ) )
                </p>
                <p>
                  H = α<sub>a</sub> · A′ + α<sub>t</sub> · T′ + α<sub>c</sub> · C′
                </p>
              </div>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {[
                  ["A, T, C", "Encoded audio, text (transcript) and context features."],
                  ["A′, T′, C′", "Their projections into a common representation space."],
                  ["R", "Reliability information (audio quality, ASR confidence, completeness, language-ID confidence, context coverage)."],
                  ["g(·)", "A small gating network that scores each modality from the features and R."],
                  ["α = (αa, αt, αc)", "Learned, per-call fusion weights; softmax makes them positive and sum to 1."],
                  ["H", "The fused representation passed to the prediction heads."],
                ].map(([term, desc]) => (
                  <div key={term} className="flex gap-3">
                    <dt className="w-32 shrink-0 font-serif font-medium text-slate-900">{term}</dt>
                    <dd className="text-slate-700">{desc}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </Section>

          <Section id="modalities" number={5} title="Modalities and reliability signals">
            <div className="grid gap-4 md:grid-cols-2">
              {MODALITIES.map(({ icon: Icon, title, signal, risks, estimate }) => (
                <Card key={title} className="gap-3 px-5 py-5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <h3 className="font-semibold">{title}</h3>
                  </div>
                  <dl className="space-y-2 text-sm">
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">Reliability signal</dt>
                      <dd className="text-slate-800">{signal}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">What can go wrong</dt>
                      <dd className="text-slate-700">{risks}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">How reliability is estimated</dt>
                      <dd className="text-slate-700">{estimate}</dd>
                    </div>
                  </dl>
                </Card>
              ))}
            </div>
          </Section>

          <Section id="dataset" number={6} title="Dataset and annotation plan">
            <Card className="gap-4 px-5 py-5">
              <ul className="space-y-2.5 text-sm text-slate-700">
                {[
                  ["Public Indic speech datasets", "Only licensed datasets; check the license and the language coverage (English, Hindi, Marathi) before use."],
                  ["Public conversational datasets", "Used only for the tasks they actually label (e.g. intent or dialogue acts), never re-purposed for labels they do not contain."],
                  ["Sales-conversation dataset", "A small consented or carefully simulated set in English, Hindi and Marathi with code-switched examples."],
                  ["Label guide", "A written annotation guide with definitions and examples for every intent, objection and readiness class."],
                  ["Annotators", "At least two annotators where feasible; inter-annotator agreement reported (e.g. Cohen's kappa); disagreements adjudicated."],
                  ["Splits", "Split by speaker, customer and source to avoid leakage, with a held-out test set that is not used for tuning."],
                ].map(([title, text]) => (
                  <li key={title} className="grid gap-1 sm:grid-cols-[220px_minmax(0,1fr)]">
                    <span className="font-medium text-slate-900">{title}</span>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </Section>

          <Section id="experiments" number={7} title="Experiment plan" description={admin ? "Update the status as the research progresses." : "Statuses are maintained by an admin."}>
            <ExperimentsTable experiments={experiments} resultCounts={resultCounts} isAdmin={admin} />
          </Section>

          <Section
            id="results"
            number={8}
            title="Evaluation results"
            description="Only real uploaded results are shown. Nothing on this dashboard is generated by LeadFlow."
          >
            {admin && <ResultsUpload />}
            <ResultsDashboard results={results} experiments={experiments} isAdmin={admin} />
          </Section>

          <Section id="ethics" number={9} title="Ethics and responsible use">
            <Card className="gap-3 px-5 py-5">
              <ul className="grid gap-2 text-sm text-slate-700 md:grid-cols-2">
                {[
                  "Consent before any call is recorded or analyzed.",
                  "Restricted access to recordings and a defined retention period.",
                  "No psychological or emotional inference from voice.",
                  "Human oversight: low-confidence predictions are flagged for review.",
                  "Performance reported per language, not only on average.",
                  "No conversion claims without real outcome-labelled data.",
                  "Limitations and dataset/model licenses documented.",
                  "AI never takes actions (status changes, deletions, contacting customers) on its own.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
            </Card>
          </Section>

          <Section id="integration" number={10} title="Integration status">
            <IntegrationStatus initial={status} />
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Bot className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              The request/response contract is documented in docs/RA-CMF-INTEGRATION.md. Start the service with npm run ra-cmf; retrain with npm run ra-cmf:train.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
