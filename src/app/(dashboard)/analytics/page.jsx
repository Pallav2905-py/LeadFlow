import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { AnalyticsToolbar } from "@/components/analytics/analytics-toolbar";
import { AnalyticsCharts } from "@/components/analytics/analytics-charts";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { formatDate } from "@/lib/format";
import { analyticsQuerySchema } from "@/lib/validation/lead";
import { getAnalytics, resolveRange } from "@/services/analytics.service";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }) {
  const user = await requirePageUser();
  const query = analyticsQuerySchema.parse(await searchParams);
  const admin = isAdmin(user);
  const range = resolveRange(query);
  const data = await getAnalytics(user, range, admin ? query.rep : undefined);
  const exportParams = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description={`Reports from your CRM data, ${formatDate(range.start)} – ${formatDate(range.end)}.${admin ? "" : " Showing leads assigned to you and unassigned leads."}`}
      />
      <AnalyticsToolbar isAdmin={admin} exportHref={`/api/analytics/export${exportParams ? `?${exportParams}` : ""}`} />
      <AnalyticsCharts data={data} />
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <FlaskConical className="size-4" aria-hidden="true" />
        Looking for model evaluation metrics?{" "}
        <Link href="/research#results" className="font-medium text-primary hover:underline">
          Open the RA-CMF research evaluation dashboard
        </Link>
      </p>
    </div>
  );
}
