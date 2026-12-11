"use client";

import { CalendarPlus, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlTabs } from "@/components/shared/url-tabs";
import { ActivityTimeline } from "@/components/leads/activity-timeline";
import { CallList } from "@/components/calls/call-list";
import { FollowUpList } from "@/components/follow-ups/follow-up-list";
import { useQuickActions } from "@/components/layout/quick-actions";

/** Timeline / Calls / Follow-ups tabs on the lead page. */
export function LeadTabs({ lead, activities, calls, followUps }) {
  const { openLogCall, openFollowUp } = useQuickActions();
  const leadRef = { id: lead.id, name: lead.name, company: lead.company };
  const pending = followUps.filter((f) => f.status === "PENDING");
  const completed = followUps.filter((f) => f.status === "COMPLETED");

  return (
    <UrlTabs defaultValue="timeline" values={["timeline", "calls", "follow-ups"]}>
      <TabsList>
        <TabsTrigger value="timeline">Timeline</TabsTrigger>
        <TabsTrigger value="calls">
          Calls <span className="text-muted-foreground tabular-nums">{calls.length}</span>
        </TabsTrigger>
        <TabsTrigger value="follow-ups">
          Follow-ups <span className="text-muted-foreground tabular-nums">{pending.length}</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="timeline">
        <Card className="px-5 py-5">
          <ActivityTimeline leadId={lead.id} activities={activities} />
        </Card>
      </TabsContent>

      <TabsContent value="calls">
        <Card className="gap-4 px-5 py-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Calls</h2>
            <Button size="sm" onClick={() => openLogCall(leadRef)}>
              <PhoneCall /> Log call
            </Button>
          </div>
          {calls.length === 0 ? (
            <EmptyState compact icon={PhoneCall} title="No calls logged" description="Log a call to keep a record and analyze the conversation." />
          ) : (
            <CallList calls={calls} />
          )}
        </Card>
      </TabsContent>

      <TabsContent value="follow-ups">
        <Card className="gap-4 px-5 py-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Follow-ups</h2>
            <Button size="sm" onClick={() => openFollowUp({ lead: leadRef })}>
              <CalendarPlus /> New follow-up
            </Button>
          </div>
          {followUps.length === 0 ? (
            <EmptyState compact icon={CalendarPlus} title="No follow-ups" description="Schedule the next step so this lead does not go cold." />
          ) : (
            <div className="space-y-5">
              <section>
                <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Pending ({pending.length})</h3>
                {pending.length ? (
                  <FollowUpList followUps={pending} showLead={false} className="rounded-lg border" />
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing pending.</p>
                )}
              </section>
              {completed.length > 0 && (
                <section>
                  <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Completed ({completed.length})</h3>
                  <FollowUpList followUps={completed} showLead={false} className="rounded-lg border" />
                </section>
              )}
            </div>
          )}
        </Card>
      </TabsContent>
    </UrlTabs>
  );
}
