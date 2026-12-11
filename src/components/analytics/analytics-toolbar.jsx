"use client";

import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/shared/filter-select";
import { useUrlParams } from "@/hooks/use-url-params";
import { useTeam } from "@/hooks/use-team";

const RANGES = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "12m", label: "Last 12 months" },
  { value: "custom", label: "Custom range" },
];

export function AnalyticsToolbar({ isAdmin, exportHref }) {
  const { searchParams, setParams, isPending } = useUrlParams();
  const { users } = useTeam(isAdmin);
  const range = searchParams.get("range") ?? "30d";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Date range"
          includeAll={false}
          value={range}
          options={RANGES}
          onChange={(v) => setParams({ range: v === "30d" ? "" : v, ...(v !== "custom" ? { from: "", to: "" } : {}) })}
        />
        {range === "custom" && (
          <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <label htmlFor="an-from">From</label>
            <Input id="an-from" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("from") ?? ""} onChange={(e) => setParams({ from: e.target.value })} />
            <label htmlFor="an-to">to</label>
            <Input id="an-to" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("to") ?? ""} onChange={(e) => setParams({ to: e.target.value })} />
          </div>
        )}
        {isAdmin && (
          <FilterSelect label="Sales rep" allLabel="All reps" value={searchParams.get("rep")} options={users.map((u) => ({ value: u.id, label: u.name }))} onChange={(v) => setParams({ rep: v })} />
        )}
        {isPending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating" />}
      </div>
      <Button variant="secondary" asChild>
        <a href={exportHref} download>
          <Download /> Export CSV
        </a>
      </Button>
    </div>
  );
}
