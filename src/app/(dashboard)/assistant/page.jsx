import { PageHeader } from "@/components/shared/page-header";
import { AssistantChat } from "@/components/ai/assistant-chat";
import { requirePageUser } from "@/lib/session";
import { isObjectId } from "@/lib/permissions";
import { isAiConfigured } from "@/lib/env";
import { getLead } from "@/services/lead.service";

export const metadata = { title: "AI Assistant" };

export default async function AssistantPage({ searchParams }) {
  const user = await requirePageUser();
  const { leadId } = await searchParams;
  let initialLead = null;
  if (typeof leadId === "string" && isObjectId(leadId)) {
    initialLead = await getLead(user, leadId)
      .then((l) => ({ id: l.id, name: l.name, company: l.company }))
      .catch(() => null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        description="Ask questions about one lead. Answers are grounded in what LeadFlow has stored – calls, transcripts, analyses, notes and follow-ups."
      />
      <AssistantChat initialLead={initialLead} aiConfigured={isAiConfigured()} />
    </div>
  );
}
