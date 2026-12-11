import { PhoneCall, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { ClearFiltersButton } from "@/components/shared/clear-filters-button";
import { CallsToolbar } from "@/components/calls/calls-toolbar";
import { CallsTable } from "@/components/calls/calls-table";
import { LogCallButton } from "@/components/calls/calls-page-actions";
import { requirePageUser } from "@/lib/session";
import { callQuerySchema } from "@/lib/validation/call";
import { listCalls } from "@/services/call.service";

export const metadata = { title: "Calls" };

export default async function CallsPage({ searchParams }) {
  const user = await requirePageUser();
  const query = callQuerySchema.parse(await searchParams);
  const data = await listCalls(user, query);
  const filtered = Boolean(query.q || query.outcome || query.language || query.analysis || query.from || query.to);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calls"
        description="Logged calls, recordings, transcripts and AI analysis. LeadFlow does not place calls – log them after they happen."
        actions={<LogCallButton />}
      />
      <Card className="gap-0 overflow-hidden py-0">
        <CallsToolbar />
        {data.total === 0 ? (
          filtered ? (
            <EmptyState icon={SearchX} tint="slate" title="No calls match these filters" description="Try another search or clear the filters.">
              <ClearFiltersButton keep={["pageSize"]} />
            </EmptyState>
          ) : (
            <EmptyState icon={PhoneCall} title="No calls logged yet" description="Log a call to keep a record, upload the recording and analyze the conversation.">
              <LogCallButton />
            </EmptyState>
          )
        ) : (
          <>
            <CallsTable calls={data.items} />
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} pageCount={data.pageCount} showPageSize={false} />
          </>
        )}
      </Card>
    </div>
  );
}
