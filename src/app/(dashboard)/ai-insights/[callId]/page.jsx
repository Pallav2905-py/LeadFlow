import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SetBreadcrumbs } from "@/components/layout/breadcrumbs";
import { AnalysisPanel } from "@/components/ai/analysis-panel";
import { requirePageUser } from "@/lib/session";
import { isObjectId } from "@/lib/permissions";
import { AppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { getCall } from "@/services/call.service";
import { hashTranscript, listCallAnalyses } from "@/services/ai-analysis.service";
import { getAiStatus } from "@/services/ai-status.service";

export const metadata = { title: "Call analysis" };

/** Full-page view of one call's AI analysis (linked from AI Insights). */
export default async function InsightDetailPage({ params }) {
  const user = await requirePageUser();
  const { callId } = await params;
  if (!isObjectId(callId)) notFound();

  let call;
  try {
    call = await getCall(user, callId);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  }
  const analyses = await listCallAnalyses(user, callId);
  const status = getAiStatus();

  return (
    <div className="space-y-6">
      <SetBreadcrumbs items={[{ label: "AI Insights", href: "/ai-insights" }, { label: `${call.displayId} · ${call.lead.name}` }]} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Analysis of {call.displayId} ·{" "}
            <Link href={`/leads/${call.lead.id}`} className="hover:underline">
              {call.lead.name}
            </Link>
          </h1>
          <p className="text-sm text-muted-foreground">
            Call on {formatDateTime(call.callDate)}
            {call.lead.company ? ` · ${call.lead.company}` : ""}
          </p>
        </div>
        <Button variant="secondary" asChild>
          <Link href={`/calls/${call.id}`}>
            <PhoneCall /> Open call <ArrowUpRight />
          </Link>
        </Button>
      </div>
      <AnalysisPanel
        call={call}
        analyses={analyses}
        aiConfigured={status.ai.configured}
        currentTranscriptHash={call.transcript?.text ? hashTranscript(call.transcript.text) : null}
      />
    </div>
  );
}
