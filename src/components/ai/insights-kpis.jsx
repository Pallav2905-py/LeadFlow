import { AlertTriangle, Gauge, MessageSquareWarning, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function Kpi({ icon: Icon, tint, label, value, footer }) {
  return (
    <Card className="gap-3 px-5 py-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex size-8 items-center justify-center rounded-lg", tint)}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="truncate text-[28px] leading-none font-semibold tracking-tight tabular-nums capitalize">{value}</p>
      <p className="min-h-4 text-xs text-muted-foreground">{footer}</p>
    </Card>
  );
}

/** KPI row for the AI Insights page (computed from stored analyses). */
export function InsightsKpis({ kpis }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi icon={Sparkles} tint="bg-ai-soft text-ai" label="Analyses this month" value={kpis.thisMonth} footer={`${kpis.total} analyzed call(s) in this view`} />
      <Kpi
        icon={AlertTriangle}
        tint="bg-amber-50 text-amber-700"
        label="Needs human review"
        value={kpis.needsReviewPct === null ? "—" : `${kpis.needsReviewPct}%`}
        footer="Of analyzed calls, not yet reviewed"
      />
      <Kpi
        icon={Gauge}
        tint="bg-green-50 text-green-700"
        label="Average readiness score"
        value={kpis.averageScore ?? "—"}
        footer="0–100 heuristic; excludes insufficient info"
      />
      <Kpi
        icon={MessageSquareWarning}
        tint="bg-red-50 text-red-600"
        label="Most common objection"
        value={kpis.topObjection?.type ?? "—"}
        footer={kpis.topObjection ? `Raised in ${kpis.topObjection.count} call(s)` : "No objections recorded"}
      />
    </div>
  );
}
