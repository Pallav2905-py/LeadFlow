import { addDays, format, startOfWeek } from "date-fns";
import { PageHeader } from "@/components/shared/page-header";
import { FollowUpsPageActions } from "@/components/follow-ups/follow-ups-page-actions";
import { FollowUpsToolbar } from "@/components/follow-ups/follow-ups-toolbar";
import { FollowUpGroups } from "@/components/follow-ups/follow-up-groups";
import { FollowUpWeek } from "@/components/follow-ups/follow-up-week";
import { Card } from "@/components/ui/card";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { followUpQuerySchema } from "@/lib/validation/follow-up";
import { listFollowUps, listWeekFollowUps } from "@/services/follow-up.service";

export const metadata = { title: "Follow-ups" };

export default async function FollowUpsPage({ searchParams }) {
  const user = await requirePageUser();
  const query = followUpQuerySchema.parse(await searchParams);
  const admin = isAdmin(user);

  let content;
  if (query.view === "week") {
    const weekStart = startOfWeek(query.week ? new Date(`${query.week}T00:00:00`) : new Date(), { weekStartsOn: 1 });
    const items = await listWeekFollowUps(user, query, weekStart);
    content = (
      <FollowUpWeek
        items={items}
        weekStart={format(weekStart, "yyyy-MM-dd")}
        prevWeek={format(addDays(weekStart, -7), "yyyy-MM-dd")}
        nextWeek={format(addDays(weekStart, 7), "yyyy-MM-dd")}
      />
    );
  } else {
    const data = await listFollowUps(user, query);
    content = <FollowUpGroups items={data.items} counts={data.counts} tab={query.tab} filtered={Boolean(query.q || query.rep || query.type || query.priority || query.from || query.to)} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Follow-ups"
        description="Calls, emails, meetings and messages you planned. Overdue means past the due time and not completed."
        actions={<FollowUpsPageActions />}
      />
      <Card className="gap-0 overflow-hidden py-0">
        <FollowUpsToolbar admin={admin} view={query.view} />
        {content}
      </Card>
    </div>
  );
}
