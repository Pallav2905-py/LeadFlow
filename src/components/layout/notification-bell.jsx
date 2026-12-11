"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PriorityBadge } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/client-api";
import { formatDueDate } from "@/lib/format";
import { labelOf, FOLLOW_UP_TYPES } from "@/constants";
import { cn } from "@/lib/utils";

/**
 * Bell showing the real number of the user's overdue + due-today follow-ups.
 * Refreshes on navigation and every 2 minutes.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const [data, setData] = useState({ count: 0, items: [] });
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch("/api/notifications"));
    } catch {
      // Keep the previous value; the bell is not critical.
    }
  }, []);

  useEffect(() => {
    // Fetching on navigation keeps the badge in sync after mutations.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, pathname]);

  useEffect(() => {
    const timer = setInterval(load, 120_000);
    return () => clearInterval(timer);
  }, [load]);

  const count = data.count;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) load();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={count ? `Notifications: ${count} follow-ups due or overdue` : "Notifications: nothing due"}
        >
          <Bell />
          {count > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Follow-ups due</p>
          <span className="text-xs text-muted-foreground tabular-nums">{count} due or overdue</span>
        </div>
        {data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-teal-soft text-teal">
              <CalendarCheck2 className="size-5" />
            </span>
            <p className="text-sm font-medium">You&apos;re all caught up</p>
            <p className="text-xs text-muted-foreground">No follow-ups are due today or overdue.</p>
          </div>
        ) : (
          <ul className="max-h-[360px] divide-y overflow-y-auto">
            {data.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/leads/${item.lead.id}?tab=follow-ups`}
                  onClick={() => setOpen(false)}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none"
                >
                  <span
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", item.overdue ? "bg-red-500" : "bg-amber-500")}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{item.lead.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {labelOf(FOLLOW_UP_TYPES, item.type)} ·{" "}
                      <span className={item.overdue ? "font-medium text-red-600" : ""}>
                        {item.overdue ? "Overdue · " : ""}
                        {formatDueDate(item.dueAt)}
                      </span>
                    </span>
                  </span>
                  <PriorityBadge priority={item.priority} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t px-4 py-2.5">
          <Link href="/follow-ups?tab=overdue" onClick={() => setOpen(false)} className="text-[13px] font-medium text-primary hover:underline">
            View all follow-ups
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
