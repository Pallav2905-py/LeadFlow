import { CalendarClock, PhoneCall, Sparkles, Target, UserPlus, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function Change({ value }) {
  if (value === null || value === undefined) return <span className="text-xs text-muted-foreground">No data for previous 30 days</span>;
  const up = value > 0;
  const flat = value === 0;
  return (
    <span className="text-xs text-muted-foreground">
      <span className={cn("font-medium tabular-nums", flat ? "text-slate-500" : up ? "text-green-700" : "text-red-600")}>
        {flat ? "0%" : `${up ? "▲" : "▼"} ${Math.abs(value)}%`}
      </span>{" "}
      vs previous 30 days
    </span>
  );
}

function Kpi({ icon: Icon, tint, label, value, footer }) {
  return (
    <Card className="gap-3 px-5 py-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex size-8 items-center justify-center rounded-lg", tint)}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">{formatNumber(value)}</p>
      <div className="min-h-4">{footer}</div>
    </Card>
  );
}

/** Six KPI cards, all computed from the database. */
export function KpiCards({ kpis }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
      <Kpi icon={Users} tint="bg-primary-soft text-primary" label="Total leads" value={kpis.totalLeads} footer={<span className="text-xs text-muted-foreground">All leads you can see</span>} />
      <Kpi icon={UserPlus} tint="bg-primary-soft text-primary" label="New leads (30 days)" value={kpis.newLeads.value} footer={<Change value={kpis.newLeads.change} />} />
      <Kpi icon={PhoneCall} tint="bg-teal-soft text-teal" label="Calls made (30 days)" value={kpis.calls.value} footer={<Change value={kpis.calls.change} />} />
      <Kpi icon={Sparkles} tint="bg-ai-soft text-ai" label="Calls analyzed (30 days)" value={kpis.analyzed.value} footer={<Change value={kpis.analyzed.change} />} />
      <Kpi icon={Target} tint="bg-teal-soft text-teal" label="Interested + qualified" value={kpis.interestedQualified} footer={<span className="text-xs text-muted-foreground">Current pipeline</span>} />
      <Kpi
        icon={CalendarClock}
        tint={kpis.followUpsDue.overdue ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"}
        label="Follow-ups due"
        value={kpis.followUpsDue.value}
        footer={
          <span className="text-xs text-muted-foreground">
            {kpis.followUpsDue.overdue ? <span className="font-medium text-red-600 tabular-nums">{kpis.followUpsDue.overdue} overdue</span> : "None overdue"} · today included
          </span>
        }
      />
    </div>
  );
}
