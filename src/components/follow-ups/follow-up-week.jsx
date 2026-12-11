"use client";

import Link from "next/link";
import { addDays, format, isSameDay, isToday } from "date-fns";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUrlParams } from "@/hooks/use-url-params";
import { useQuickActions } from "@/components/layout/quick-actions";
import { FOLLOW_UP_TYPES, labelOf } from "@/constants";
import { cn } from "@/lib/utils";

const PRIORITY_BAR = { HIGH: "border-l-red-500", MEDIUM: "border-l-amber-500", LOW: "border-l-slate-300" };

/** Seven-day calendar of follow-ups (Monday first). */
export function FollowUpWeek({ items, weekStart, prevWeek, nextWeek }) {
  const { setParams } = useUrlParams();
  const { openFollowUp } = useQuickActions();
  const start = new Date(`${weekStart}T00:00:00`);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const now = new Date();

  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {format(days[0], "d MMM")} – {format(days[6], "d MMM yyyy")}
        </p>
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon-sm" aria-label="Previous week" onClick={() => setParams({ week: prevWeek })}>
            <ChevronLeft />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setParams({ week: "" })}>
            This week
          </Button>
          <Button variant="secondary" size="icon-sm" aria-label="Next week" onClick={() => setParams({ week: nextWeek })}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid gap-2 overflow-x-auto md:grid-cols-7">
        {days.map((day) => {
          const dayItems = items.filter((f) => isSameDay(new Date(f.dueAt), day));
          return (
            <div key={day.toISOString()} className={cn("min-h-[180px] rounded-lg border bg-white p-2", isToday(day) && "border-primary/50 ring-1 ring-primary/20")}>
              <p className={cn("mb-2 text-xs font-medium", isToday(day) ? "text-primary" : "text-muted-foreground")}>
                {format(day, "EEE d")}
                {isToday(day) && " · Today"}
              </p>
              <ul className="space-y-1.5">
                {dayItems.map((f) => {
                  const done = f.status === "COMPLETED";
                  const overdue = !done && new Date(f.dueAt) < now;
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => openFollowUp({ followUp: f })}
                        className={cn(
                          "w-full rounded-md border border-l-4 px-2 py-1.5 text-left text-xs transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
                          PRIORITY_BAR[f.priority],
                          done && "opacity-60",
                          overdue && "bg-red-50/60"
                        )}
                        title={`${labelOf(FOLLOW_UP_TYPES, f.type)} with ${f.lead.name}${f.notes ? ` – ${f.notes}` : ""}`}
                      >
                        <span className="flex items-center gap-1 font-medium text-foreground">
                          {done && <Check className="size-3 text-green-600" aria-label="Completed" />}
                          <span className="truncate">{f.lead.name}</span>
                        </span>
                        <span className={cn("block", overdue ? "text-red-600" : "text-muted-foreground")}>
                          {format(new Date(f.dueAt), "HH:mm")} · {labelOf(FOLLOW_UP_TYPES, f.type)}
                          {overdue ? " · overdue" : ""}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {dayItems.length === 0 && <p className="text-xs text-muted-foreground/70">—</p>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Click an item to edit it. Completed items are faded. Left border shows priority (red high, amber medium, grey low).{" "}
        <Link href="/follow-ups" className="text-primary hover:underline">
          Back to list
        </Link>
      </p>
    </div>
  );
}
