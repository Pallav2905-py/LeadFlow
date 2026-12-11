"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/shared/filter-select";
import { useUrlParams } from "@/hooks/use-url-params";
import { useTeam } from "@/hooks/use-team";
import { CUSTOMER_INTENTS, READINESS, toOptions } from "@/constants";

const FILTER_KEYS = ["readiness", "intent", "review", "rep", "from", "to"];
const REVIEW_OPTIONS = [
  { value: "needs", label: "Needs review" },
  { value: "reviewed", label: "Reviewed" },
];

export function InsightsToolbar({ showRep }) {
  const { searchParams, setParams, clearParams } = useUrlParams();
  const { users } = useTeam(showRep);
  const hasFilters = FILTER_KEYS.some((k) => searchParams.get(k));

  return (
    <div className="flex flex-wrap items-center gap-2 border-b p-4">
      <FilterSelect label="Readiness" allLabel="Any readiness" value={searchParams.get("readiness")} options={toOptions(READINESS)} onChange={(v) => setParams({ readiness: v })} />
      <FilterSelect
        label="Intent"
        allLabel="Any intent"
        value={searchParams.get("intent")}
        options={CUSTOMER_INTENTS.map((i) => ({ value: i, label: i }))}
        onChange={(v) => setParams({ intent: v })}
      />
      <FilterSelect label="Review" allLabel="Any review state" value={searchParams.get("review")} options={REVIEW_OPTIONS} onChange={(v) => setParams({ review: v })} />
      {showRep && (
        <FilterSelect
          label="Sales rep"
          allLabel="All reps"
          value={searchParams.get("rep")}
          options={users.map((u) => ({ value: u.id, label: u.name }))}
          onChange={(v) => setParams({ rep: v })}
        />
      )}
      <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <label htmlFor="ins-from">Analyzed from</label>
        <Input id="ins-from" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("from") ?? ""} onChange={(e) => setParams({ from: e.target.value })} />
        <label htmlFor="ins-to">to</label>
        <Input id="ins-to" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("to") ?? ""} onChange={(e) => setParams({ to: e.target.value })} />
      </div>
      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={() => clearParams()}>
          <X /> Clear filters
        </Button>
      )}
    </div>
  );
}
