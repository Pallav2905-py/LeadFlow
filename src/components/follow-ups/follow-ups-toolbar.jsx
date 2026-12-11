"use client";

import { useEffect, useState } from "react";
import { CalendarDays, List, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/shared/filter-select";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlParams } from "@/hooks/use-url-params";
import { useTeam } from "@/hooks/use-team";
import { FOLLOW_UP_TYPES, PRIORITIES, toOptions } from "@/constants";
import { cn } from "@/lib/utils";

const FILTER_KEYS = ["q", "rep", "type", "priority", "from", "to"];

export function FollowUpsToolbar({ admin, view }) {
  const { searchParams, setParams, clearParams, isPending } = useUrlParams();
  const { users } = useTeam(admin);
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const debounced = useDebounce(search, 350);

  useEffect(() => {
    if ((searchParams.get("q") ?? "") !== debounced.trim()) setParams({ q: debounced.trim() });
    // Only react to the debounced text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const hasFilters = FILTER_KEYS.some((k) => searchParams.get(k));
  const repOptions = [{ value: "me", label: "Assigned to me" }, ...(admin ? users.map((u) => ({ value: u.id, label: u.name })) : [])];

  return (
    <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by lead name"
            aria-label="Search follow-ups"
            className="h-8 pl-9 text-[13px]"
          />
          {isPending && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>
        <FilterSelect label="Assignee" allLabel={admin ? "Everyone" : "All visible"} value={searchParams.get("rep")} options={repOptions} onChange={(v) => setParams({ rep: v })} />
        <FilterSelect label="Type" allLabel="All types" value={searchParams.get("type")} options={toOptions(FOLLOW_UP_TYPES)} onChange={(v) => setParams({ type: v })} />
        <FilterSelect label="Priority" allLabel="Any priority" value={searchParams.get("priority")} options={toOptions(PRIORITIES)} onChange={(v) => setParams({ priority: v })} />
        {view !== "week" && (
          <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <label htmlFor="fu-from">Due from</label>
            <Input id="fu-from" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("from") ?? ""} onChange={(e) => setParams({ from: e.target.value })} />
            <label htmlFor="fu-to">to</label>
            <Input id="fu-to" type="date" className="h-8 w-[140px] text-[13px]" value={searchParams.get("to") ?? ""} onChange={(e) => setParams({ to: e.target.value })} />
          </div>
        )}
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              clearParams(["tab", "view", "week"]);
            }}
          >
            <X /> Clear filters
          </Button>
        )}
      </div>
      <div className="inline-flex shrink-0 rounded-md border bg-white p-0.5" role="group" aria-label="View">
        {[
          { value: "list", label: "List", icon: List },
          { value: "week", label: "Week", icon: CalendarDays },
        ].map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => setParams({ view: value === "list" ? "" : value, week: "" })}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
              view === value ? "bg-primary-soft text-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
    </div>
  );
}
