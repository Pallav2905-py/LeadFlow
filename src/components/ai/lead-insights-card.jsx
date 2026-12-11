"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarPlus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AiNote } from "@/components/shared/ai-note";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge, ReadinessBadge } from "@/components/shared/status-badge";
import { useQuickActions } from "@/components/layout/quick-actions";
import { followUpPrefillFromAnalysis } from "@/lib/ai/next-action";
import { formatDate } from "@/lib/format";

/** Right-column card on the lead page: summary of the latest AI analysis. */
export function LeadInsightsCard({ lead, analysis, latestCallId }) {
  const { openFollowUp } = useQuickActions();

  if (!analysis) {
    return (
      <Card className="gap-0 border-indigo-100 py-0">
        <div className="flex items-center gap-2 border-b border-indigo-100 bg-ai-soft/60 px-5 py-3">
          <Sparkles className="size-4 text-ai" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-indigo-900">AI lead insights</h2>
        </div>
        <EmptyState
          compact
          icon={Sparkles}
          tint="indigo"
          title="No analysis yet"
          description={latestCallId ? "Upload the latest call's recording; once it is transcribed automatically, analyze it." : "Log a call with its recording to get AI insights."}
        >
          {latestCallId && (
            <Button size="sm" variant="secondary" asChild>
              <Link href={`/calls/${latestCallId}?tab=transcript`}>
                Open latest call <ArrowRight />
              </Link>
            </Button>
          )}
        </EmptyState>
      </Card>
    );
  }

  const objections = Array.isArray(analysis.objections) ? analysis.objections : [];
  const requirements = Array.isArray(analysis.requirements) ? analysis.requirements : [];
  const next = analysis.suggestedNextAction ?? {};

  return (
    <Card className="gap-0 border-indigo-100 py-0">
      <div className="flex items-center justify-between gap-2 border-b border-indigo-100 bg-ai-soft/60 px-5 py-3">
        <span className="flex items-center gap-2">
          <Sparkles className="size-4 text-ai" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-indigo-900">AI lead insights</h2>
        </span>
        <Link href={`/ai-insights/${analysis.callId}`} className="text-xs font-medium text-indigo-700 hover:underline">
          Full analysis
        </Link>
      </div>
      <div className="space-y-4 px-5 py-4">
        {analysis.requiresHumanReview && !analysis.reviewedAt && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> Human review recommended for this analysis.
          </p>
        )}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Readiness</span>
            <ReadinessBadge readiness={analysis.leadReadiness} />
          </div>
          {analysis.readinessExplanation?.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-slate-600">
              {analysis.readinessExplanation.slice(0, 3).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Detected intent</span>
          <Badge tone="indigo">{analysis.customerIntent ?? "Unclear"}</Badge>
        </div>
        {objections.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Main objections</p>
            <ul className="space-y-1">
              {objections.slice(0, 3).map((o, i) => (
                <li key={i} className="flex items-start justify-between gap-2 text-[13px]">
                  <span className="text-slate-700">{o.detail}</span>
                  <Badge tone={o.resolved_in_call ? "green" : "amber"} className="shrink-0">
                    {o.resolved_in_call ? "Resolved" : "Open"}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
        {requirements.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Key requirements</p>
            <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-slate-700">
              {requirements.slice(0, 4).map((r, i) => (
                <li key={i}>{r.detail}</li>
              ))}
            </ul>
          </div>
        )}
        {next.action && (
          <div className="space-y-2 rounded-lg bg-ai-soft/50 p-3 ring-1 ring-indigo-100">
            <p className="text-xs font-medium text-indigo-800">Suggested next action</p>
            <p className="text-sm font-medium text-foreground">{next.action}</p>
            {next.detail && <p className="text-[13px] text-slate-600">{next.detail}</p>}
            {next.suggested_timing && <p className="text-xs text-muted-foreground">Timing: {next.suggested_timing}</p>}
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() =>
                openFollowUp({
                  lead: { id: lead.id, name: lead.name, company: lead.company },
                  prefill: followUpPrefillFromAnalysis(analysis),
                })
              }
            >
              <CalendarPlus /> Create follow-up from this
            </Button>
          </div>
        )}
        <div className="space-y-1 border-t pt-3">
          <p className="text-xs text-muted-foreground">Analyzed {formatDate(analysis.createdAt)} · LeadFlow AI</p>
          <AiNote />
        </div>
      </div>
    </Card>
  );
}
