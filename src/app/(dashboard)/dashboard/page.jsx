import { format } from "date-fns";
import { PageHeader } from "@/components/shared/page-header";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { FollowUpReminders } from "@/components/dashboard/follow-up-reminders";
import { GetStarted } from "@/components/dashboard/get-started";
import { QuickActionButtons } from "@/components/dashboard/quick-action-buttons";
import { requirePageUser } from "@/lib/session";
import { greeting } from "@/lib/format";
import { getDashboardData } from "@/services/analytics.service";
import { getReminders } from "@/services/follow-up.service";
import { listRecentActivity } from "@/services/activity.service";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePageUser();
  const [data, reminders, activities] = await Promise.all([
    getDashboardData(user),
    getReminders(user),
    listRecentActivity(user, 10),
  ]);
  const firstName = user.name.split(" ")[0];
  const showChecklist = Object.values(data.checklist).some((v) => !v);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        description={format(new Date(), "EEEE, d MMMM yyyy")}
        actions={<QuickActionButtons />}
      />
      <KpiCards kpis={data.kpis} />
      {showChecklist && <GetStarted checklist={data.checklist} />}
      {!data.isEmpty && <DashboardCharts data={data} />}
      <div className="grid gap-6 xl:grid-cols-2">
        <FollowUpReminders overdue={reminders.overdue} upcoming={reminders.upcoming} />
        <RecentActivity activities={activities} />
      </div>
    </div>
  );
}
