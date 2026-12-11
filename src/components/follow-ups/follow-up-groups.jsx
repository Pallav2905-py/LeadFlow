"use client";

import { CalendarCheck, CalendarClock, CheckCircle2, SearchX } from "lucide-react";
import { format, isToday, isTomorrow, isYesterday, startOfDay } from "date-fns";
import { EmptyState } from "@/components/shared/empty-state";
import { FollowUpList } from "@/components/follow-ups/follow-up-list";
import { useUrlParams } from "@/hooks/use-url-params";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
];

const EMPTY = {
  today: { icon: CalendarCheck, title: "Nothing due today", description: "Follow-ups due later today appear here." },
  upcoming: { icon: CalendarClock, title: "No upcoming follow-ups", description: "Schedule one from a lead, a call analysis or the button above." },
  overdue: { icon: CheckCircle2, title: "No overdue follow-ups", description: "You're all caught up." },
  completed: { icon: CheckCircle2, title: "No completed follow-ups yet", description: "Completed follow-ups and their outcomes are listed here." },
};

function dayLabel(date) {
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "EEEE, d MMM yyyy");
}

/** Tab bar with counts + follow-ups grouped by day. */
export function FollowUpGroups({ items, counts, tab, filtered }) {
  const { setParams } = useUrlParams();
  const groups = [];
  for (const item of items) {
    const date = new Date(tab === "completed" ? item.completedAt ?? item.dueAt : item.dueAt);
    const key = startOfDay(date).toISOString();
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      group = { key, label: dayLabel(date), items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  const empty = EMPTY[tab];

  return (
    <>
      <div role="tablist" aria-label="Follow-up status" className="flex gap-1 overflow-x-auto border-b px-4">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={tab === t.value}
            onClick={() => setParams({ tab: t.value === "today" ? "" : t.value })}
            className={cn(
              "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              tab === t.value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                t.value === "overdue" && counts.overdue > 0 ? "bg-red-50 text-red-700" : "bg-subtle text-muted-foreground"
              )}
            >
              {counts[t.value]}
            </span>
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchX} tint="slate" title="No follow-ups match these filters" description="Try other filters or clear them." />
        ) : (
          <EmptyState icon={empty.icon} tint={tab === "overdue" ? "green" : "blue"} title={empty.title} description={empty.description} />
        )
      ) : (
        <div>
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h2 className="sticky top-0 z-[1] border-b bg-background px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {group.label} <span className="font-normal tabular-nums">· {group.items.length}</span>
              </h2>
              <FollowUpList followUps={group.items} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}
