"use client";

import { ChartCard } from "@/components/charts/chart-card";
import { DonutChart, GroupedBarChart, HorizontalBarChart, TrendAreaChart } from "@/components/charts/charts";
import { CHART_COLORS, STATUS_CHART_COLORS } from "@/constants";

/** The five dashboard charts. Empty data shows an empty state, never sample numbers. */
export function DashboardCharts({ data }) {
  const pipelineTotal = data.pipeline.reduce((s, r) => s + r.value, 0);
  const leadsTotal = data.leadsOverTime.reduce((s, r) => s + r.leads, 0);
  const activityTotal = data.monthlyActivity.reduce((s, r) => s + r.calls + r.analyses + r.followUps, 0);
  const statusRows = data.pipeline.filter((r) => r.value > 0);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ChartCard title="Lead pipeline" description="Leads at each stage, in pipeline order" isEmpty={pipelineTotal === 0} emptyDescription="Add leads to see your pipeline.">
        <HorizontalBarChart data={data.pipeline} colors={STATUS_CHART_COLORS} valueLabel="Leads" />
      </ChartCard>
      <ChartCard title="Leads created" description="New leads per month, last 6 months" isEmpty={leadsTotal === 0} emptyDescription="Leads created in the last 6 months will appear here.">
        <TrendAreaChart data={data.leadsOverTime} series={[{ key: "leads", label: "New leads" }]} />
      </ChartCard>
      <ChartCard title="Call outcomes" description="All logged calls by outcome" isEmpty={data.callOutcomes.length === 0} emptyDescription="Log calls to see how they end.">
        <DonutChart data={data.callOutcomes} centerLabel="Calls" />
      </ChartCard>
      <ChartCard title="Lead status distribution" description="Share of leads in each status" isEmpty={statusRows.length === 0} emptyDescription="Add leads to see their status mix.">
        <DonutChart data={statusRows} colors={STATUS_CHART_COLORS} centerLabel="Leads" />
      </ChartCard>
      <ChartCard
        className="xl:col-span-2"
        title="Monthly sales activity"
        description="Calls logged, conversations analyzed and follow-ups completed per month"
        isEmpty={activityTotal === 0}
        emptyDescription="Activity from the last 6 months will appear here."
      >
        <GroupedBarChart
          data={data.monthlyActivity}
          series={[
            { key: "calls", label: "Calls", color: CHART_COLORS[0] },
            { key: "analyses", label: "AI analyses", color: CHART_COLORS[1] },
            { key: "followUps", label: "Follow-ups completed", color: CHART_COLORS[2] },
          ]}
        />
      </ChartCard>
    </div>
  );
}
