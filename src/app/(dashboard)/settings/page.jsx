import { PageHeader } from "@/components/shared/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { requirePageUser } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { getOrganization, listUsers } from "@/services/user.service";
import { getAiStatus } from "@/services/ai-status.service";
import { getDataSummary } from "@/services/data.service";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  const [team, organization, dataSummary] = await Promise.all([listUsers(user), getOrganization(user), getDataSummary(user)]);

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Your profile, team, organization, AI integrations and data." />
      <SettingsTabs
        user={user}
        isAdmin={isAdmin(user)}
        team={team}
        organization={organization}
        aiStatus={getAiStatus()}
        dataSummary={dataSummary}
      />
    </div>
  );
}
