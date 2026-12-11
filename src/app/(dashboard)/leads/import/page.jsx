import { PageHeader } from "@/components/shared/page-header";
import { SetBreadcrumbs } from "@/components/layout/breadcrumbs";
import { ImportWizard } from "@/components/leads/import-wizard";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { env } from "@/lib/env";

export const metadata = { title: "Import leads" };

export default async function ImportLeadsPage() {
  const user = await requirePageUser();
  return (
    <div className="space-y-6">
      <SetBreadcrumbs items={[{ label: "Leads", href: "/leads" }, { label: "Import" }]} />
      <PageHeader title="Import leads" description="Add many leads at once from a CSV or Excel (.xlsx) file. You can review everything before it is saved." />
      <ImportWizard isAdmin={isAdmin(user)} currentUserId={user.id} maxImportMb={env.MAX_IMPORT_MB} />
    </div>
  );
}
