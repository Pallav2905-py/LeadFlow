"use client";

import { Building2, Database, Sparkles, UserRound, Users } from "lucide-react";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UrlTabs } from "@/components/shared/url-tabs";
import { ProfileSettings } from "@/components/settings/profile-settings";
import { TeamSettings } from "@/components/settings/team-settings";
import { OrganizationSettings } from "@/components/settings/organization-settings";
import { AiSettings } from "@/components/settings/ai-settings";
import { DataSettings } from "@/components/settings/data-settings";

export function SettingsTabs({ user, isAdmin, team, organization, aiStatus, dataSummary }) {
  return (
    <UrlTabs defaultValue="profile" values={["profile", "team", "organization", "ai", "data"]}>
      <TabsList className="flex-wrap">
        <TabsTrigger value="profile">
          <UserRound /> Profile
        </TabsTrigger>
        <TabsTrigger value="team">
          <Users /> Team
        </TabsTrigger>
        <TabsTrigger value="organization">
          <Building2 /> Organization
        </TabsTrigger>
        <TabsTrigger value="ai">
          <Sparkles /> AI &amp; integrations
        </TabsTrigger>
        <TabsTrigger value="data">
          <Database /> Data &amp; privacy
        </TabsTrigger>
      </TabsList>
      <TabsContent value="profile">
        <ProfileSettings user={user} />
      </TabsContent>
      <TabsContent value="team">
        <TeamSettings team={team} currentUserId={user.id} isAdmin={isAdmin} />
      </TabsContent>
      <TabsContent value="organization">
        <OrganizationSettings organization={organization} isAdmin={isAdmin} memberCount={team.filter((u) => u.isActive).length} />
      </TabsContent>
      <TabsContent value="ai">
        <AiSettings status={aiStatus} isAdmin={isAdmin} />
      </TabsContent>
      <TabsContent value="data">
        <DataSettings summary={dataSummary} isAdmin={isAdmin} />
      </TabsContent>
    </UrlTabs>
  );
}
