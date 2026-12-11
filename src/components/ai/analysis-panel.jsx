"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileText, KeyRound, RefreshCw, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { AnalysisStatusBadge, Badge } from "@/components/shared/status-badge";
import { AnalysisView } from "@/components/ai/analysis-view";
import { AgentFlow } from "@/components/ai/agent-flow";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";
import { neutralAiText } from "@/lib/neutral-text";
import { READINESS, labelOf } from "@/constants";

function ErrorCard({ error, onRetry }) {
  const rateLimited = error.code === "AI_RATE_LIMIT" || error.status === 429;
  return (
    <div
      role="alert"
      className={
        rateLimited
          ? "flex flex-wrap items-start justify-between gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
          : "flex flex-wrap items-start justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200"
      }
    >
      <p className="flex items-start gap-2">
        {rateLimited ? <AlertTriangle className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
        <span>
          {error.message}
          {error.code && <span className="ml-1 text-xs opacity-70">({error.code})</span>}
        </span>
      </p>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw /> Try again
        </Button>
      )}
    </div>
  );
}

function NotConfiguredCard() {
  return (
    <Card className="gap-3 px-5 py-5">
      <div className="flex items-center gap-2">
        <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-base font-semibold">AI is not configured</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        AI analysis needs an AI API key on the server. Add it to the <code className="rounded bg-subtle px-1 py-0.5 text-xs">.env</code> file
        (see the README) and restart the server.
      </p>
      <p className="text-xs text-muted-foreground">Everything else in LeadFlow works without it.</p>
    </Card>
  );
}

/**
 * AI analysis tab of a call: run / re-run the analysis (button click only), show the
 * latest result or an earlier one from history, and handle every error state.
 */
export function AnalysisPanel({ call, analyses, aiConfigured, currentTranscriptHash }) {
  const router = useRouter();
  // While an analysis runs: {} → { result } or { error }; the agent graph finishes, then hands back.
  const [flow, setFlow] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  const latest = analyses[0] ?? null;
  const selected = analyses.find((a) => a.id === selectedId) ?? latest;
  const transcriptText = call.transcript?.text ?? "";
  const hasTranscript = Boolean(transcriptText.trim());
  const transcriptStats = useMemo(
    () => ({ words: transcriptText.split(/\s+/).filter(Boolean).length, language: call.transcript?.language ?? null }),
    [transcriptText, call.transcript?.language]
  );

  async function analyze(force) {
    setFlow({});
    setError(null);
    try {
      const result = await apiFetch(`/api/calls/${call.id}/analyze`, { method: "POST", body: { force } });
      setFlow({ result });
    } catch (err) {
      setFlow({ error: err });
    }
    // Load the saved result (or the failed record) while the graph finishes.
    router.refresh();
  }

  function finishFlow() {
    if (flow?.result) {
      const { analysis, cached } = flow.result;
      setSelectedId(analysis.id);
      if (cached) toast.info("The transcript has not changed – showing the existing analysis. Use Re-analyze for a fresh one.");
      else toast.success(analysis.requiresHumanReview ? "Analysis complete – human review recommended" : "Analysis complete");
    } else if (flow?.error) {
      setError(flow.error);
    }
    setFlow(null);
  }

  if (!hasTranscript && !latest) {
    return (
      <Card>
        <EmptyState
          icon={FileText}
          tint="indigo"
          title="No transcript yet"
          description="LeadFlow analyzes the call transcript, which is generated automatically when the call recording is uploaded."
        >
          <Button variant="secondary" asChild>
            <Link href={`/calls/${call.id}?tab=transcript`} scroll={false}>
              <FileText /> Go to transcript
            </Link>
          </Button>
        </EmptyState>
      </Card>
    );
  }

  if (flow) {
    return <AgentFlow transcript={transcriptStats} result={flow.result ?? null} error={flow.error ?? null} onFinished={finishFlow} />;
  }

  if (!latest) {
    return (
      <div className="space-y-4">
        {!aiConfigured ? (
          <NotConfiguredCard />
        ) : (
          <Card className="items-center gap-4 border-indigo-100 px-6 py-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-ai-soft">
              <Sparkles className="size-6 text-ai" aria-hidden="true" />
            </div>
            <div className="max-w-lg space-y-1.5">
              <h2 className="text-base font-semibold">Analyze this conversation</h2>
              <p className="text-sm text-muted-foreground">
                LeadFlow AI reads the transcript and returns the customer&apos;s intent, requirements, objections, engagement signals,
                a readiness estimate and a suggested next action – each backed by quotes from the transcript.
              </p>
              <p className="text-xs text-muted-foreground">
                The transcript text is processed by LeadFlow AI on the server. Nothing is changed automatically.
              </p>
            </div>
            <Button variant="ai" onClick={() => analyze(false)}>
              <Sparkles /> Analyze with AI
            </Button>
          </Card>
        )}
        {error && <ErrorCard error={error} onRetry={() => analyze(false)} />}
      </div>
    );
  }

  const transcriptMatches = !currentTranscriptHash || selected.transcriptHash === currentTranscriptHash;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <AnalysisStatusBadge status={call.analysisStatus} />
          {analyses.length > 1 ? (
            <label className="flex items-center gap-2 text-muted-foreground">
              <span className="sr-only">Choose an analysis</span>
              <select
                value={selected.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="h-8 rounded-md border bg-white px-2 text-[13px] text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                {analyses.map((a, i) => (
                  <option key={a.id} value={a.id}>
                    {i === 0 ? "Latest · " : ""}
                    {formatDateTime(a.createdAt)} ·{" "}
                    {a.status === "FAILED" ? "Failed" : `${labelOf(READINESS, a.leadReadiness)}${a.readinessScore != null ? ` ${a.readinessScore}` : ""}`}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="text-muted-foreground">Analyzed {formatDateTime(latest.createdAt)}</span>
          )}
          {selected.id !== latest.id && <Badge tone="slate">Earlier analysis</Badge>}
        </div>
        {aiConfigured && hasTranscript && (
          <Button variant="ai" size="sm" onClick={() => analyze(true)}>
            <RefreshCw /> Re-analyze
          </Button>
        )}
      </div>

      {call.analysisOutdated && selected.id === latest.id && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-900 ring-1 ring-blue-200">
          <p className="flex items-center gap-2">
            <AlertTriangle className="size-4" aria-hidden="true" /> The transcript changed after this analysis.
          </p>
          {aiConfigured && (
            <Button size="sm" variant="secondary" onClick={() => analyze(false)}>
              <Sparkles /> Analyze updated transcript
            </Button>
          )}
        </div>
      )}
      {!aiConfigured && <p className="text-xs text-muted-foreground">AI is not configured, so new analyses cannot be run. Saved analyses remain visible.</p>}
      {error && <ErrorCard error={error} onRetry={() => analyze(true)} />}

      {selected.status === "FAILED" ? (
        <Card className="gap-3 px-5 py-5">
          <p className="flex items-center gap-2 text-sm font-medium text-red-800">
            <XCircle className="size-4" aria-hidden="true" /> This analysis failed
          </p>
          <p className="text-sm text-muted-foreground">{neutralAiText(selected.errorMessage) ?? "The AI returned an unusable response."}</p>
          {aiConfigured && hasTranscript && (
            <div>
              <Button size="sm" variant="ai" onClick={() => analyze(true)}>
                <RefreshCw /> Try again
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <AnalysisView
          key={selected.id}
          analysis={selected}
          transcriptText={call.transcript?.text ?? ""}
          transcriptMatches={transcriptMatches}
          lead={call.lead}
          showReview={selected.id === latest.id || !selected.reviewedAt}
        />
      )}
    </div>
  );
}
