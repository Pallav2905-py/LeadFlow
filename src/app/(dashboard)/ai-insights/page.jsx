import { SearchX, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ClearFiltersButton } from "@/components/shared/clear-filters-button";
import { InsightsKpis } from "@/components/ai/insights-kpis";
import { InsightsToolbar } from "@/components/ai/insights-toolbar";
import { InsightsTable } from "@/components/ai/insights-table";
import { LeadsToPrioritize } from "@/components/ai/leads-to-prioritize";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { isAiConfigured } from "@/lib/env";
import { insightsQuerySchema } from "@/lib/validation/analysis";
import { getInsightsOverview, getLeadsToPrioritize } from "@/services/ai-analysis.service";

export const metadata = { title: "AI Insights" };

export default async function AiInsightsPage({ searchParams }) {
  const user = await requirePageUser();
  const filters = insightsQuerySchema.parse(await searchParams);
  const [overview, prioritize] = await Promise.all([getInsightsOverview(user, filters), getLeadsToPrioritize(user)]);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Insights"
        description="Results of LeadFlow AI conversation analysis across your calls. Readiness is a heuristic estimate – always check the evidence."
      />
      {!isAiConfigured() && (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700 ring-1 ring-slate-200">
          AI is not configured, so no new analyses can be run. Add an AI API key to <code className="text-xs">.env</code> (see the README) and restart the server.
        </p>
      )}
      <InsightsKpis kpis={overview.kpis} />
      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="min-w-0 gap-0 overflow-hidden py-0">
          <InsightsToolbar showRep={isAdmin(user)} />
          {overview.rows.length === 0 ? (
            filtered ? (
              <EmptyState icon={SearchX} tint="slate" title="No analyses match these filters" description="Try other filters or clear them.">
                <ClearFiltersButton />
              </EmptyState>
            ) : (
              <EmptyState
                icon={Sparkles}
                tint="indigo"
                title="No analyzed calls yet"
                description="Open a call, add its transcript and click “Analyze with AI”. Results appear here."
              />
            )
          ) : (
            <InsightsTable rows={overview.rows} />
          )}
        </Card>
        <LeadsToPrioritize leads={prioritize} />
      </div>
    </div>
  );
}
