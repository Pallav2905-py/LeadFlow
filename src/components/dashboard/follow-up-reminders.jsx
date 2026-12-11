"use client";

import Link from "next/link";
import { CalendarCheck2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionTitle } from "@/components/shared/page-header";
import { FollowUpList } from "@/components/follow-ups/follow-up-list";

/** Overdue (red accent) and next-7-days follow-ups with inline "Mark done". */
export function FollowUpReminders({ overdue, upcoming }) {
  return (
    <Card className="gap-4 px-5 py-5">
      <SectionTitle
        title="Follow-up reminders"
        description="Overdue and due in the next 7 days"
        action={
          <Link href="/follow-ups" className="text-[13px] font-medium text-primary hover:underline">
            View all
          </Link>
        }
      />
      {overdue.length === 0 && upcoming.length === 0 ? (
        <EmptyState compact icon={CalendarCheck2} tint="teal" title="Nothing due" description="No overdue follow-ups and nothing due this week." />
      ) : (
        <div className="space-y-4">
          {overdue.length > 0 && (
            <section className="rounded-lg border-l-4 border-red-400 bg-red-50/40 pl-3">
              <h3 className="pt-2 text-xs font-semibold tracking-wide text-red-700 uppercase">Overdue ({overdue.length})</h3>
              <FollowUpList followUps={overdue} compact />
            </section>
          )}
          {upcoming.length > 0 && (
            <section className="pl-1">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Upcoming ({upcoming.length})</h3>
              <FollowUpList followUps={upcoming} compact />
            </section>
          )}
        </div>
      )}
    </Card>
  );
}
