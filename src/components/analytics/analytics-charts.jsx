"use client";

import { ChartCard } from "@/components/charts/chart-card";
import { DonutChart, GroupedBarChart, HorizontalBarChart, TrendAreaChart } from "@/components/charts/charts";
import { CHART_COLORS, READINESS_CHART_COLORS, STATUS_CHART_COLORS } from "@/constants";
import { formatNumber } from "@/lib/format";

const sum = (rows, key = "value") => rows.reduce((s, r) => s + (r[key] ?? 0), 0);
const MIN = 3;

const FOLLOW_UP_COLORS = { onTime: "#16A34A", late: "#F59E0B", overdue: "#EF4444", pending: "#94A3B8" };

function Totals({ totals }) {
  const items = [
    ["New leads", totals.leads],
    ["Calls logged", totals.calls],
    ["Calls analyzed", totals.analyses],
    ["Follow-ups due", totals.followUps],
  ];
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl border bg-white px-5 py-4">
          <p className="text-[13px] text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">{formatNumber(value)}</p>
        </div>
      ))}
    </div>
  );
}

/** The eleven analytics charts; each shows an empty state below its minimum data. */
export function AnalyticsCharts({ data }) {
  const funnelTop = data.funnel[0]?.value ?? 0;
  const funnelRows = data.funnel.map((r) => ({
    ...r,
    label: funnelTop ? `${r.label} (${Math.round((r.value / funnelTop) * 100)}%)` : r.label,
  }));
  const followUpRows = data.followUpCompletion.filter((r) => r.value > 0);

  return (
    <div className="space-y-6">
      <Totals totals={data.totals} />
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          className="xl:col-span-2"
          title="Lead growth"
          description={`New leads per ${data.unit} and running total in this period`}
          isEmpty={data.totals.leads === 0}
          emptyDescription="No leads were created in this period."
        >
          <TrendAreaChart
            data={data.leadGrowth}
            series={[
              { key: "cumulative", label: "Running total", color: CHART_COLORS[0] },
              { key: "newLeads", label: "New leads", color: CHART_COLORS[1] },
            ]}
          />
        </ChartCard>
        <ChartCard title="Lead status distribution" description="Leads created in this period, by current status" isEmpty={sum(data.statusDistribution) === 0} emptyDescription="No leads in this period.">
          <DonutChart data={data.statusDistribution} colors={STATUS_CHART_COLORS} centerLabel="Leads" />
        </ChartCard>
        <ChartCard title="Lead sources" description="Where leads in this period came from" isEmpty={sum(data.sources) === 0} emptyDescription="No leads in this period.">
          <HorizontalBarChart data={data.sources} valueLabel="Leads" />
        </ChartCard>
        <ChartCard title="Call outcomes" description="Calls logged in this period" isEmpty={sum(data.callOutcomes) === 0} emptyDescription="No calls were logged in this period.">
          <DonutChart data={data.callOutcomes} centerLabel="Calls" />
        </ChartCard>
        <ChartCard title="Call languages" description="Language recorded for each call" isEmpty={sum(data.languages) === 0} emptyDescription="No calls were logged in this period.">
          <HorizontalBarChart data={data.languages} valueLabel="Calls" color={CHART_COLORS[3]} />
        </ChartCard>
        <ChartCard
          title="Most common objections"
          description="From AI analyses (latest per call); one call can raise several"
          isEmpty={data.totals.analyses < MIN}
          emptyDescription={`Analyze at least ${MIN} calls to see objection trends (${data.totals.analyses} so far).`}
        >
          {data.objections.length ? (
            <HorizontalBarChart data={data.objections} valueLabel="Calls" color={CHART_COLORS[2]} />
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No objections were found in the analyzed calls.</p>
          )}
        </ChartCard>
        <ChartCard
          title="Customer intent"
          description="Detected intent, latest analysis per call"
          isEmpty={data.totals.analyses < MIN}
          emptyDescription={`Analyze at least ${MIN} calls to see intent distribution (${data.totals.analyses} so far).`}
        >
          <DonutChart data={data.intents} centerLabel="Calls" />
        </ChartCard>
        <ChartCard
          title="Lead readiness"
          description="AI heuristic readiness, latest analysis per call"
          isEmpty={data.totals.analyses < MIN}
          emptyDescription={`Analyze at least ${MIN} calls to see readiness distribution (${data.totals.analyses} so far).`}
        >
          <DonutChart data={data.readiness} colors={READINESS_CHART_COLORS} centerLabel="Calls" />
        </ChartCard>
        <ChartCard
          title="Follow-up completion"
          description="Follow-ups due in this period: completed on time, late, overdue or not yet due"
          isEmpty={sum(followUpRows) < MIN}
          emptyDescription={`Needs at least ${MIN} follow-ups due in this period.`}
        >
          <DonutChart data={followUpRows} colors={FOLLOW_UP_COLORS} centerLabel="Follow-ups" />
        </ChartCard>
        <ChartCard
          className="xl:col-span-2"
          title="Sales rep activity"
          description="Calls logged, follow-ups completed and leads moved to Converted, per rep"
          isEmpty={data.repActivity.length === 0}
          emptyDescription="No rep activity in this period."
        >
          <GroupedBarChart
            data={data.repActivity}
            series={[
              { key: "calls", label: "Calls", color: CHART_COLORS[0] },
              { key: "followUpsCompleted", label: "Follow-ups completed", color: CHART_COLORS[1] },
              { key: "converted", label: "Leads converted", color: CHART_COLORS[2] },
            ]}
          />
        </ChartCard>
        <ChartCard
          className="xl:col-span-2"
          title="Conversion funnel"
          description="Leads created in this period that ever reached each stage (from the status history)"
          isEmpty={funnelTop < MIN}
          emptyDescription={`Needs at least ${MIN} leads created in this period.`}
        >
          <HorizontalBarChart data={funnelRows} valueLabel="Leads" labelWidth={190} />
        </ChartCard>
      </div>
    </div>
  );
}
