import Link from "next/link";
import { RelativeTime } from "@/components/shared/relative-time";
import { Activity } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionTitle } from "@/components/shared/page-header";
import { ACTIVITY_STYLE } from "@/components/leads/activity-style";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { neutralAiText } from "@/lib/neutral-text";

/** Latest leads, analyses, completed follow-ups and status changes. */
export function RecentActivity({ activities }) {
  return (
    <Card className="gap-4 px-5 py-5">
      <SectionTitle title="Recent activity" description="Across the leads you can see" />
      {activities.length === 0 ? (
        <EmptyState compact icon={Activity} tint="slate" title="No activity yet" description="New leads, analyzed calls and completed follow-ups will show up here." />
      ) : (
        <ul className="space-y-3.5">
          {activities.map((a) => {
            const style = ACTIVITY_STYLE[a.type] ?? ACTIVITY_STYLE.LEAD_UPDATED;
            const Icon = style.icon;
            return (
              <li key={a.id} className="flex gap-3">
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", style.tint)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <Link href={`/leads/${a.lead.id}`} className="font-medium hover:text-primary">
                      {a.lead.name}
                    </Link>{" "}
                    <span className="text-slate-600">– {neutralAiText(a.description)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground" title={formatDateTime(a.createdAt)}>
                    {a.user?.name} · <RelativeTime value={a.createdAt} />
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
