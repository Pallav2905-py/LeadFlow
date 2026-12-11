"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  CircleHelp,
  Loader2,
  MessageSquareQuote,
  Minus,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AiLabel, AiNote } from "@/components/shared/ai-note";
import { Badge, ReadinessBadge } from "@/components/shared/status-badge";
import { LeadStatusChanger } from "@/components/leads/lead-header";
import { useQuickActions } from "@/components/layout/quick-actions";
import { followUpPrefillFromAnalysis } from "@/lib/ai/next-action";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { READINESS, labelOf } from "@/constants";

/* ───────────── evidence highlighting ───────────── */

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Find where a quote occurs in the transcript (case/whitespace-insensitive). */
function locateQuote(transcript, quote) {
  const parts = String(quote ?? "")
    .replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, "")
    .split(/\s*(?:\.\.\.|…)\s*/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  const ranges = [];
  for (const part of parts) {
    const pattern = part.split(/\s+/).map(escapeRegex).join("\\s+");
    try {
      const match = new RegExp(pattern, "iu").exec(transcript);
      if (match) ranges.push([match.index, match.index + match[0].length]);
    } catch {
      /* ignore malformed patterns */
    }
  }
  return ranges;
}

/** Collect every verified quote with a stable id, plus its ranges in the transcript. */
function useEvidenceIndex(analysis, transcriptText) {
  return useMemo(() => {
    const quotes = [];
    const push = (quote, verified, label) => {
      if (!quote || !verified || !transcriptText) return null;
      const ranges = locateQuote(transcriptText, quote);
      if (!ranges.length) return null;
      const id = `ev-${quotes.length}`;
      quotes.push({ id, ranges, label });
      return id;
    };
    const ids = {
      requirements: (analysis.requirements ?? []).map((r) => push(r.evidence_quote, r.verified, r.detail)),
      objections: (analysis.objections ?? []).map((o) => push(o.evidence_quote, o.verified, o.detail)),
      engagement: (analysis.engagementIndicators ?? []).map((e) => push(e.evidence_quote, e.verified, e.signal)),
      evidence: (analysis.evidence ?? []).map((e) => push(e.quote, e.verified, e.supports)),
    };

    // Flatten to non-overlapping segments (first quote wins on overlap).
    const marks = quotes
      .flatMap((q) => q.ranges.map(([start, end]) => ({ start, end, id: q.id, label: q.label })))
      .sort((a, b) => a.start - b.start);
    const segments = [];
    let cursor = 0;
    const seen = new Set();
    for (const mark of marks) {
      if (mark.start < cursor) continue;
      if (mark.start > cursor) segments.push({ text: transcriptText.slice(cursor, mark.start) });
      const firstForId = !seen.has(mark.id);
      seen.add(mark.id);
      segments.push({ text: transcriptText.slice(mark.start, mark.end), id: mark.id, anchor: firstForId, label: mark.label });
      cursor = mark.end;
    }
    if (transcriptText && cursor < transcriptText.length) segments.push({ text: transcriptText.slice(cursor) });
    return { ids, segments, count: quotes.length };
  }, [analysis, transcriptText]);
}

/* ───────────── small pieces ───────────── */

const READINESS_COLORS = { HIGH: "#16A34A", MEDIUM: "#D97706", LOW: "#64748B", INSUFFICIENT_INFORMATION: "#94A3B8" };

/** Semi-circular score gauge (0–100); shows "—" for insufficient information. */
export function ReadinessGauge({ readiness, score }) {
  const value = typeof score === "number" ? Math.max(0, Math.min(100, score)) : null;
  const radius = 52;
  const length = Math.PI * radius;
  const color = READINESS_COLORS[readiness] ?? "#94A3B8";
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 128 72" className="h-[84px] w-[150px]" role="img" aria-label={value === null ? "Readiness score not available" : `Readiness score ${value} out of 100`}>
        <path d="M 12 64 A 52 52 0 0 1 116 64" fill="none" stroke="#E2E8F0" strokeWidth="10" strokeLinecap="round" />
        {value !== null && (
          <path
            d="M 12 64 A 52 52 0 0 1 116 64"
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${(value / 100) * length} ${length}`}
          />
        )}
        <text x="64" y="58" textAnchor="middle" className="fill-foreground" style={{ fontSize: 22, fontWeight: 600 }}>
          {value ?? "—"}
        </text>
      </svg>
      <ReadinessBadge readiness={readiness} />
    </div>
  );
}

function Section({ title, count, children, className }) {
  return (
    <section className={cn("space-y-2.5", className)}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        {title}
        {typeof count === "number" && <span className="text-xs font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  );
}

function QuoteButton({ quote, verified, evidenceId, onJump }) {
  if (!quote) return null;
  return (
    <div className="mt-1.5 flex items-start gap-1.5">
      <MessageSquareQuote className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      {evidenceId ? (
        <button
          type="button"
          onClick={() => onJump(evidenceId)}
          className="text-left text-xs text-slate-600 italic underline decoration-indigo-300 decoration-dotted underline-offset-2 hover:text-indigo-700"
          title="Show in transcript"
        >
          “{quote}”
        </button>
      ) : (
        <span className="text-xs text-slate-500 italic">“{quote}”</span>
      )}
      {!verified && (
        <Badge tone="amber" className="shrink-0" title="This quote was not found in the transcript">
          Unverified
        </Badge>
      )}
    </div>
  );
}

const DIRECTION = {
  positive: { icon: ThumbsUp, tone: "green", label: "Positive" },
  negative: { icon: ThumbsDown, tone: "red", label: "Negative" },
  neutral: { icon: Minus, tone: "slate", label: "Neutral" },
};
const SEVERITY_TONE = { high: "red", medium: "amber", low: "slate" };

/* ───────────── main view ───────────── */

/**
 * Full rendering of one completed analysis, with the transcript next to it.
 * Clicking a quote scrolls to its highlight in the transcript and flashes it.
 */
export function AnalysisView({ analysis, transcriptText, transcriptMatches = true, lead, showReview = true }) {
  const router = useRouter();
  const { openFollowUp } = useQuickActions();
  const transcriptRef = useRef(null);
  const [reviewing, setReviewing] = useState(false);
  const { ids, segments, count } = useEvidenceIndex(analysis, transcriptText);
  const next = analysis.suggestedNextAction ?? {};
  const needsReview = analysis.requiresHumanReview && !analysis.reviewedAt;

  function jump(id) {
    const container = transcriptRef.current;
    const el = container?.querySelector(`[data-evidence="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    container.querySelectorAll(`[data-evidence="${id}"]`).forEach((node) => {
      node.classList.remove("evidence-flash");
      void node.offsetWidth; // restart the animation
      node.classList.add("evidence-flash");
    });
  }

  async function markReviewed() {
    setReviewing(true);
    try {
      await apiFetch(`/api/ai/analyses/${analysis.id}/review`, { method: "POST" });
      toast.success("Marked as reviewed");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="min-w-0 space-y-6">
        {(needsReview || analysis.uncertaintyNotes?.length > 0) && (
          <div className={cn("space-y-2 rounded-lg px-4 py-3 ring-1", needsReview ? "bg-amber-50 ring-amber-200" : "bg-slate-50 ring-slate-200")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={cn("flex items-center gap-2 text-sm font-medium", needsReview ? "text-amber-900" : "text-slate-800")}>
                <AlertTriangle className="size-4" aria-hidden="true" />
                {needsReview ? "Human review recommended" : "Notes on uncertainty"}
              </p>
              {needsReview && showReview && (
                <Button size="sm" variant="secondary" onClick={markReviewed} disabled={reviewing}>
                  {reviewing ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Mark as reviewed
                </Button>
              )}
            </div>
            {analysis.uncertaintyNotes?.length > 0 && (
              <ul className={cn("list-disc space-y-0.5 pl-5 text-[13px]", needsReview ? "text-amber-900" : "text-slate-700")}>
                {analysis.uncertaintyNotes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {analysis.reviewedAt && (
          <p className="flex items-center gap-2 text-sm text-green-800">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Reviewed{analysis.reviewedBy?.name ? ` by ${analysis.reviewedBy.name}` : ""} on {formatDateTime(analysis.reviewedAt)}
          </p>
        )}

        <Card className="gap-5 px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">Summary</h2>
                <AiLabel />
              </div>
              <p className="text-sm leading-relaxed text-slate-700">{analysis.summary}</p>
              {analysis.keyPoints?.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {analysis.keyPoints.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                </ul>
              )}
            </div>
            <ReadinessGauge readiness={analysis.leadReadiness} score={analysis.readinessScore} />
          </div>
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Customer intent</p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="indigo">{analysis.customerIntent ?? "Unclear"}</Badge>
                {analysis.intentConfidence && <span className="text-xs text-muted-foreground">{analysis.intentConfidence} confidence</span>}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Lead readiness <span className="font-normal">(heuristic, not a trained model)</span>
              </p>
              {analysis.readinessExplanation?.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-slate-700">
                  {analysis.readinessExplanation.map((reason, i) => (
                    <li key={i}>{reason}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted-foreground">{labelOf(READINESS, analysis.leadReadiness)}</p>
              )}
            </div>
          </div>
        </Card>

        {next.action && (
          <Card className="gap-3 border-indigo-100 bg-ai-soft/40 px-5 py-5">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-indigo-950">Suggested next action</h2>
              <AiLabel />
            </div>
            <p className="text-sm font-medium text-foreground">{next.action}</p>
            {next.detail && <p className="text-sm text-slate-700">{next.detail}</p>}
            {next.suggested_timing && <p className="text-xs text-muted-foreground">Suggested timing: {next.suggested_timing}</p>}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                size="sm"
                onClick={() =>
                  openFollowUp({
                    lead: { id: lead.id, name: lead.name, company: lead.company },
                    prefill: followUpPrefillFromAnalysis(analysis),
                  })
                }
              >
                <CalendarPlus /> Create follow-up
              </Button>
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                Lead status: <LeadStatusChanger lead={lead} />
              </span>
            </div>
            <p className="text-xs text-muted-foreground">Nothing is changed automatically – you decide what to do.</p>
          </Card>
        )}

        <Card className="gap-6 px-5 py-5">
          <Section title="Requirements" count={analysis.requirements?.length ?? 0}>
            {analysis.requirements?.length ? (
              <ul className="space-y-3">
                {analysis.requirements.map((r, i) => (
                  <li key={i} className="text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="blue" className="capitalize">
                        {r.category}
                      </Badge>
                      <span className="text-slate-800">{r.detail}</span>
                    </div>
                    <QuoteButton quote={r.evidence_quote} verified={r.verified} evidenceId={ids.requirements[i]} onJump={jump} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No specific requirements were mentioned.</p>
            )}
          </Section>

          <Section title="Objections" count={analysis.objections?.length ?? 0}>
            {analysis.objections?.length ? (
              <ul className="space-y-3">
                {analysis.objections.map((o, i) => (
                  <li key={i} className="text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="slate" className="capitalize">
                        {o.type}
                      </Badge>
                      <Badge tone={SEVERITY_TONE[o.severity] ?? "slate"}>{o.severity} severity</Badge>
                      <Badge tone={o.resolved_in_call ? "green" : "amber"}>{o.resolved_in_call ? "Resolved in call" : "Open"}</Badge>
                    </div>
                    <p className="mt-1 text-slate-800">{o.detail}</p>
                    <QuoteButton quote={o.evidence_quote} verified={o.verified} evidenceId={ids.objections[i]} onJump={jump} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No objections were raised.</p>
            )}
          </Section>

          <Section title="Engagement indicators" count={analysis.engagementIndicators?.length ?? 0}>
            <p className="-mt-1 text-xs text-muted-foreground">Observable conversation behaviour only – not emotions or psychology.</p>
            {analysis.engagementIndicators?.length ? (
              <ul className="space-y-3">
                {analysis.engagementIndicators.map((e, i) => {
                  const meta = DIRECTION[e.direction] ?? DIRECTION.neutral;
                  return (
                    <li key={i} className="text-sm">
                      <div className="flex items-center gap-2">
                        <Badge tone={meta.tone} icon={meta.icon}>
                          {meta.label}
                        </Badge>
                        <span className="text-slate-800">{e.signal}</span>
                      </div>
                      <QuoteButton quote={e.evidence_quote} verified={e.verified} evidenceId={ids.engagement[i]} onJump={jump} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No clear engagement signals.</p>
            )}
          </Section>

          {analysis.evidence?.length > 0 && (
            <Section title="Supporting evidence" count={analysis.evidence.length}>
              <ul className="space-y-2.5">
                {analysis.evidence.map((e, i) => (
                  <li key={i} className="text-sm">
                    {e.supports && <p className="text-xs font-medium text-muted-foreground">{e.supports}</p>}
                    <QuoteButton quote={e.quote} verified={e.verified} evidenceId={ids.evidence[i]} onJump={jump} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </Card>

        <div className="space-y-1">
          <AiNote />
          <p className="text-xs text-muted-foreground">
            LeadFlow AI · prompt {analysis.promptVersion}
            {analysis.language ? ` · detected language: ${analysis.language}` : ""} · {formatDateTime(analysis.createdAt)}
          </p>
        </div>
      </div>

      <div className="min-w-0">
        <Card className="gap-3 px-5 py-5 xl:sticky xl:top-20">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Transcript</h2>
            <span className="text-xs text-muted-foreground">
              {count} highlighted quote{count === 1 ? "" : "s"}
            </span>
          </div>
          {!transcriptMatches && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
              <CircleHelp className="mt-0.5 size-3.5 shrink-0" />
              The transcript was edited after this analysis, so some quotes may no longer be highlighted.
            </p>
          )}
          {transcriptText ? (
            <div
              ref={transcriptRef}
              className="max-h-[70vh] overflow-y-auto rounded-lg border bg-subtle/40 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-700"
            >
              {segments.map((segment, i) =>
                segment.id ? (
                  <mark
                    key={i}
                    data-evidence={segment.id}
                    id={segment.anchor ? segment.id : undefined}
                    title={segment.label}
                    className="rounded bg-indigo-100 px-0.5 text-indigo-950"
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={i}>{segment.text}</span>
                )
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">The transcript is no longer available.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
