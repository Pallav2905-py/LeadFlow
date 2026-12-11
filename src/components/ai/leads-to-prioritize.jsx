"use client";

import Link from "next/link";
import { CalendarPlus, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { LeadStatusBadge } from "@/components/shared/status-badge";
import { useQuickActions } from "@/components/layout/quick-actions";

/**
 * High-readiness leads without an upcoming follow-up. Computed with a plain
 * database query (no AI call) from the latest stored analyses.
 */
export function LeadsToPrioritize({ leads }) {
  const { openFollowUp } = useQuickActions();
  return (
    <Card className="h-fit gap-3 px-5 py-5">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Target className="size-4 text-primary" aria-hidden="true" /> Leads to prioritize
        </h2>
        <p className="text-xs text-muted-foreground">High readiness in the latest analysis and no upcoming follow-up.</p>
      </div>
      {leads.length === 0 ? (
        <EmptyState compact icon={Target} tint="slate" title="Nothing to prioritize" description="High-readiness leads without a scheduled follow-up appear here." />
      ) : (
        <ul className="divide-y">
          {leads.map((lead) => (
            <li key={lead.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <Link href={`/leads/${lead.id}`} className="block truncate text-sm font-medium hover:text-primary">
                  {lead.name}
                </Link>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <LeadStatusBadge status={lead.status} />
                  {lead.latestReadinessScore != null && <span className="tabular-nums">Score {lead.latestReadinessScore}</span>}
                </div>
              </div>
              <Button
                size="icon-sm"
                variant="secondary"
                aria-label={`Schedule follow-up for ${lead.name}`}
                title="Schedule follow-up"
                onClick={() => openFollowUp({ lead: { id: lead.id, name: lead.name, company: lead.company } })}
              >
                <CalendarPlus />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
