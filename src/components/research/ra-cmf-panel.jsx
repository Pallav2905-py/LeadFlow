"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, AudioLines, FileText, FlaskConical, Info, Loader2, Play, RefreshCw, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const MODALITIES = [
  { key: "audio", label: "Audio", icon: AudioLines, color: "#0d9488" },
  { key: "text", label: "Transcript", icon: FileText, color: "#4f46e5" },
  { key: "context", label: "Context", icon: Users, color: "#d97706" },
];
const CUE_LABELS = {
  asked_questions: "Asked questions",
  requested_demo: "Requested a demo",
  requested_pricing: "Requested pricing",
  committed_next_step: "Committed to a next step",
  hesitation: "Hesitation",
  disengaged: "Disengaged",
};
const READINESS_TONE = { HIGH: "green", MEDIUM: "amber", LOW: "slate", INSUFFICIENT_INFORMATION: "slate" };
const READINESS_LABEL = { HIGH: "High", MEDIUM: "Medium", LOW: "Low", INSUFFICIENT_INFORMATION: "Insufficient Information" };
const pct = (v) => (v == null ? "–" : `${Math.round(v * 100)}%`);

function Bar({ value, color, label }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((value ?? 0) * 100)} aria-label={label}>
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(value ?? 0) * 100}%`, background: color }} />
    </div>
  );
}

function Stat({ title, children, hint }) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/70">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <div className="mt-1">{children}</div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FusionCard({ prediction }) {
  const { reliability = {}, fusionWeights = {} } = prediction;
  return (
    <Card className="gap-4 px-5 py-5">
      <div>
        <h3 className="text-sm font-semibold">Reliability and fusion</h3>
        <p className="text-xs text-muted-foreground">
          How trustworthy each input looked (reliability r) and how much the model relied on it (fusion weight α, sums to 100%).
        </p>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-full" aria-label="Fusion weights">
        {MODALITIES.map((m) => (
          <div
            key={m.key}
            className="h-full border-r-2 border-white last:border-r-0"
            style={{ width: `${(fusionWeights[m.key] ?? 0) * 100}%`, background: m.color }}
            title={`${m.label} α = ${pct(fusionWeights[m.key])}`}
          />
        ))}
      </div>
      <div className="space-y-3">
        {MODALITIES.map((m) => {
          const Icon = m.icon;
          const missing = m.key === "audio" && reliability.audio == null;
          return (
            <div key={m.key} className="grid grid-cols-[110px_1fr_1fr] items-center gap-3 text-sm">
              <span className="flex items-center gap-1.5 font-medium">
                <Icon className="size-4" style={{ color: m.color }} aria-hidden="true" /> {m.label}
              </span>
              {missing ? (
                <span className="col-span-2 text-xs text-muted-foreground">No recording – this input was left out of the fusion.</span>
              ) : (
                <>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Reliability r</span>
                      <span className="font-medium text-foreground tabular-nums">{pct(reliability[m.key])}</span>
                    </div>
                    <Bar value={reliability[m.key]} color={m.color} label={`${m.label} reliability`} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Weight α</span>
                      <span className="font-medium text-foreground tabular-nums">{pct(fusionWeights[m.key])}</span>
                    </div>
                    <Bar value={fusionWeights[m.key]} color={m.color} label={`${m.label} fusion weight`} />
                  </div>
                </>
              )}
            </div>
          );
        })}
        {reliability.language_id != null && (
          <p className="text-xs text-muted-foreground">
            Language identification reliability: <span className="font-medium text-foreground">{pct(reliability.language_id)}</span>
          </p>
        )}
      </div>
    </Card>
  );
}

function PredictionsCard({ prediction }) {
  const p = prediction.predictions ?? {};
  const intents = Object.entries(p.intent?.probabilities ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  return (
    <Card className="gap-4 px-5 py-5">
      <h3 className="text-sm font-semibold">Prediction heads</h3>
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Customer intent</p>
        {intents.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[1fr_44px] items-center gap-2 text-sm">
            <div className="space-y-1">
              <span className={cn(label === p.intent?.label && "font-medium")}>{label}</span>
              <Bar value={value} color="#6366f1" label={`${label} probability`} />
            </div>
            <span className="text-right text-xs tabular-nums text-muted-foreground">{pct(value)}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Objections detected</p>
          {p.objections?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {p.objections.map((o) => (
                <Badge key={o.type} tone="red">
                  {o.type} · {pct(o.probability)}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">None above 50%.</p>
          )}
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Engagement cues</p>
          {p.engagement_cues?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {p.engagement_cues.map((c) => (
                <Badge key={c.cue} tone={c.cue === "hesitation" || c.cue === "disengaged" ? "amber" : "teal"}>
                  {CUE_LABELS[c.cue] ?? c.cue} · {pct(c.probability)}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">None above 50%.</p>
          )}
        </div>
      </div>
    </Card>
  );
}

function SignalsCard({ prediction }) {
  const s = prediction.signals ?? {};
  const rows = [
    s.language && ["Detected language", `${s.language.code} (${pct(s.language.confidence)} confidence)`],
    s.audio && ["Audio SNR (estimate)", `${s.audio.snr_db?.toFixed(1)} dB`],
    s.audio && ["Speech activity", pct(s.audio.speech_ratio)],
    s.audio && ["Audio analysed", `${Math.round(s.audio.duration_s ?? 0)} s`],
    s.transcript && ["Transcript", `${s.transcript.words} words · ${s.transcript.turns} turns`],
    s.transcript && ["Unfamiliar words", pct(s.transcript.out_of_vocabulary_rate)],
  ].filter(Boolean);
  if (!rows.length) return null;
  return (
    <Card className="gap-3 px-5 py-5">
      <h3 className="text-sm font-semibold">Input signals</h3>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Signals are measured from the recording and transcript. A high share of unfamiliar words means the call differs from the training data,
        which lowers transcript reliability.
      </p>
    </Card>
  );
}

/**
 * "Research model" tab of a call: runs the RA-CMF inference service on demand and
 * shows its prediction separately from the LeadFlow AI analysis.
 */
export function RaCmfPanel({ call, predictions, configured }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const latest = predictions[0] ?? null;
  const hasInput = Boolean(call.transcript?.text?.trim() || call.recording?.storageKey);

  async function run() {
    setRunning(true);
    try {
      await apiFetch(`/api/calls/${call.id}/ra-cmf`, { method: "POST" });
      toast.success("RA-CMF prediction ready");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRunning(false);
    }
  }

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-indigo-600 text-white shadow-sm">
          <FlaskConical className="size-5" aria-hidden="true" />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">RA-CMF · Reliability-Aware Contextual Multimodal Fusion</h2>
            <Badge tone="indigo">Research model</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Fuses the recording, the transcript and the call context, weighting each by how reliable it looks. Separate from the LeadFlow AI analysis –
            nothing is changed automatically.
          </p>
        </div>
      </div>
      {configured && hasInput && (
        <Button variant={latest ? "secondary" : "ai"} size="sm" onClick={run} disabled={running} className="shrink-0">
          {running ? <Loader2 className="animate-spin" /> : latest ? <RefreshCw /> : <Play />}
          {running ? "Running…" : latest ? "Run again" : "Run RA-CMF"}
        </Button>
      )}
    </div>
  );

  if (!configured) {
    return (
      <Card className="gap-4 px-5 py-5">
        {header}
        <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-muted-foreground ring-1 ring-slate-200">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          The RA-CMF service is not connected. Start it with <code className="rounded bg-white px-1 text-xs">npm run ra-cmf</code> and set
          <code className="rounded bg-white px-1 text-xs">RA_CMF_INFERENCE_URL</code> in .env (see the Research page).
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="gap-4 px-5 py-5">
        {header}
        {latest?.notice && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {latest.notice}
          </p>
        )}
        {running && !latest && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" /> Encoding audio, transcript and context…
          </div>
        )}
        {!latest && !running && (
          <EmptyState
            compact
            icon={FlaskConical}
            tint="indigo"
            title={hasInput ? "No RA-CMF prediction yet" : "No recording or transcript"}
            description={hasInput ? "Run the research model to see its prediction for this call." : "Upload the call recording first."}
          >
            {!hasInput && (
              <Button variant="secondary" size="sm" asChild>
                <Link href={`/calls/${call.id}?tab=overview`} scroll={false}>
                  Go to overview
                </Link>
              </Button>
            )}
          </EmptyState>
        )}
        {latest && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat title="Lead readiness" hint="Heuristic 0–100 score, not a conversion probability">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums">{latest.score ?? "–"}</span>
                <Badge tone={READINESS_TONE[latest.readiness]}>{READINESS_LABEL[latest.readiness]}</Badge>
              </div>
            </Stat>
            <Stat title="Customer intent" hint={`${pct(latest.predictions?.intent?.probabilities?.[latest.predictions?.intent?.label])} probability`}>
              <span className="text-base font-semibold">{latest.predictions?.intent?.label}</span>
            </Stat>
            <Stat title="Uncertainty" hint={latest.uncertainty?.method}>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums">{pct(latest.uncertainty?.score)}</span>
                {latest.uncertainty?.requires_review ? <Badge tone="amber">Needs human review</Badge> : <Badge tone="green">Confident</Badge>}
              </div>
            </Stat>
          </div>
        )}
        {latest?.warnings?.length > 0 && (
          <ul className="space-y-1 text-xs text-amber-800">
            {latest.warnings.map((w) => (
              <li key={w} className="flex gap-1.5">
                <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" /> {w}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {latest && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <FusionCard prediction={latest} />
            <PredictionsCard prediction={latest} />
          </div>
          <SignalsCard prediction={latest} />
          <p className="text-xs text-muted-foreground">
            {latest.modelVersion} · run {formatDateTime(latest.createdAt)}
            {latest.latencyMs != null && ` · ${latest.latencyMs} ms`}
            {predictions.length > 1 && ` · ${predictions.length} runs stored for this call`}
          </p>
        </>
      )}
    </div>
  );
}
