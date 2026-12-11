import LeadNotFound from "./not-found";
import { LeadHeader } from "@/components/leads/lead-header";
import { LeadInfoCard } from "@/components/leads/lead-info-card";
import { LeadTabs } from "@/components/leads/lead-tabs";
import { LeadInsightsCard } from "@/components/ai/lead-insights-card";
import { requirePageUser } from "@/lib/session";
import { isObjectId } from "@/lib/permissions";
import { AppError } from "@/lib/errors";
import { canDeleteLead, getLead } from "@/services/lead.service";
import { listLeadActivities } from "@/services/activity.service";
import { listLeadCalls } from "@/services/call.service";
import { listLeadFollowUps } from "@/services/follow-up.service";
import { getLatestLeadAnalysis } from "@/services/ai-analysis.service";

export async function generateMetadata() {
  return { title: "Lead" };
}

export default async function LeadDetailPage({ params }) {
  const user = await requirePageUser();
  const { id } = await params;
  // Rendered directly rather than throwing notFound: throwing inside the streamed
  // loading boundary can leave the response hanging under `next dev` (Next.js 16).
  if (!isObjectId(id)) return <LeadNotFound />;

  let lead;
  try {
    lead = await getLead(user, id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return <LeadNotFound />;
    throw error;
  }

  const [activities, calls, followUps, analysis] = await Promise.all([
    listLeadActivities(user, id),
    listLeadCalls(user, id),
    listLeadFollowUps(user, id),
    getLatestLeadAnalysis(user, id),
  ]);

  return (
    <div className="space-y-6">
      <LeadHeader lead={lead} canDelete={Boolean(canDeleteLead(user, lead))} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <LeadTabs lead={lead} activities={activities} calls={calls} followUps={followUps} />
        </div>
        <div className="space-y-6">
          <LeadInsightsCard lead={lead} analysis={analysis} latestCallId={calls[0]?.id ?? null} />
          <LeadInfoCard lead={lead} />
        </div>
      </div>
    </div>
  );
}
