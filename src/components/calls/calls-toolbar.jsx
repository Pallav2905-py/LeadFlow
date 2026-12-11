"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/shared/filter-select";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlParams } from "@/hooks/use-url-params";
import { ANALYSIS_STATUSES, CALL_LANGUAGES, CALL_OUTCOMES, toOptions } from "@/constants";

const FILTER_KEYS = ["q", "outcome", "language", "analysis", "from", "to"];

export function CallsToolbar() {
  const { searchParams, setParams, clearParams, isPending } = useUrlParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const debounced = useDebounce(search, 350);

  useEffect(() => {
    if ((searchParams.get("q") ?? "") !== debounced.trim()) setParams({ q: debounced.trim() });
    // Only react to the debounced text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const hasFilters = FILTER_KEYS.some((k) => searchParams.get(k));

  return (
    <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:items-center">
      <div className="relative w-full xl:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by lead name or call ID"
          aria-label="Search calls"
          className="h-8 pl-9 text-[13px]"
        />
        {isPending && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Outcome" allLabel="All outcomes" value={searchParams.get("outcome")} options={toOptions(CALL_OUTCOMES)} onChange={(v) => setParams({ outcome: v })} />
        <FilterSelect label="Language" allLabel="All languages" value={searchParams.get("language")} options={toOptions(CALL_LANGUAGES)} onChange={(v) => setParams({ language: v })} />
        <FilterSelect label="AI analysis" allLabel="Any analysis status" value={searchParams.get("analysis")} options={toOptions(ANALYSIS_STATUSES)} onChange={(v) => setParams({ analysis: v })} />
        <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <label htmlFor="calls-from">From</label>
          <Input id="calls-from" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("from") ?? ""} onChange={(e) => setParams({ from: e.target.value })} />
          <label htmlFor="calls-to">to</label>
          <Input id="calls-to" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("to") ?? ""} onChange={(e) => setParams({ to: e.target.value })} />
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              clearParams(["pageSize"]);
            }}
          >
            <X /> Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
