import { SearchX, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { LeadsToolbar } from "@/components/leads/leads-toolbar";
import { LeadsTable } from "@/components/leads/leads-table";
import { LeadsEmptyActions, LeadsPageActions } from "@/components/leads/leads-page-actions";
import { ClearFiltersButton } from "@/components/shared/clear-filters-button";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { leadQuerySchema } from "@/lib/validation/lead";
import { listLeads } from "@/services/lead.service";
import { listAssignableUsers } from "@/services/user.service";

export const metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }) {
  const user = await requirePageUser();
  const query = leadQuerySchema.parse(await searchParams);
  const [data, team] = await Promise.all([listLeads(user, query), listAssignableUsers(user)]);
  const filtered = Boolean(query.q || query.status || query.source || query.readiness || query.assignedTo);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        description={isAdmin(user) ? "Every lead in your organization." : "Leads assigned to you and unassigned leads."}
        actions={<LeadsPageActions canExport={data.total > 0} />}
      />
      <Card className="gap-0 overflow-hidden py-0">
        <LeadsToolbar team={team} isAdmin={isAdmin(user)} />
        {data.total === 0 ? (
          filtered ? (
            <EmptyState icon={SearchX} tint="slate" title="No leads match these filters" description="Try a different search or clear the filters.">
              <ClearFiltersButton keep={["sort", "dir", "pageSize"]} />
            </EmptyState>
          ) : (
            <EmptyState icon={Users} title="No leads yet" description="Add your first lead or import a CSV file.">
              <LeadsEmptyActions />
            </EmptyState>
          )
        ) : (
          <>
            <LeadsTable leads={data.items} sort={query.sort} dir={query.dir} team={team} />
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} pageCount={data.pageCount} />
          </>
        )}
      </Card>
    </div>
  );
}
