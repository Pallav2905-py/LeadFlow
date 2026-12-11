"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/shared/filter-select";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlParams } from "@/hooks/use-url-params";
import { LEAD_SOURCES, LEAD_STATUSES, READINESS, toOptions } from "@/constants";

const FILTER_KEYS = ["q", "status", "source", "readiness", "assignedTo"];

/** Search + filters for the leads list. Everything lives in the URL. */
export function LeadsToolbar({ team, isAdmin }) {
  const { searchParams, setParams, clearParams, isPending } = useUrlParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const debounced = useDebounce(search, 350);

  useEffect(() => {
    if ((searchParams.get("q") ?? "") !== debounced.trim()) setParams({ q: debounced.trim() });
    // Only react to the debounced text, not to every URL change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const hasFilters = FILTER_KEYS.some((k) => searchParams.get(k));
  const repOptions = [
    { value: "me", label: "Assigned to me" },
    { value: "unassigned", label: "Unassigned" },
    ...(isAdmin ? team.map((u) => ({ value: u.id, label: u.name })) : []),
  ];

  return (
    <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
      <div className="relative w-full lg:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone, company"
          aria-label="Search leads"
          className="h-8 pl-9 text-[13px]"
        />
        {isPending && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Status" allLabel="All statuses" value={searchParams.get("status")} options={toOptions(LEAD_STATUSES)} onChange={(v) => setParams({ status: v })} />
        <FilterSelect label="Source" allLabel="All sources" value={searchParams.get("source")} options={toOptions(LEAD_SOURCES)} onChange={(v) => setParams({ source: v })} />
        <FilterSelect
          label="Rep"
          allLabel="All reps"
          value={searchParams.get("assignedTo")}
          options={repOptions}
          onChange={(v) => setParams({ assignedTo: v })}
        />
        <FilterSelect
          label="Readiness"
          allLabel="Any readiness"
          value={searchParams.get("readiness")}
          options={[...toOptions(READINESS), { value: "NONE", label: "Not assessed" }]}
          onChange={(v) => setParams({ readiness: v })}
        />
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              clearParams(["sort", "dir", "pageSize"]);
            }}
          >
            <X /> Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
