import { handleRoute, ok } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { buildLeadContext } from "@/services/assistant.service";

/** GET /api/ai/assistant/context?leadId= – what the assistant knows (no Gemini call). */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const leadId = new URL(request.url).searchParams.get("leadId") ?? "";
  assertObjectId(leadId, "Lead");
  const { facts } = await buildLeadContext(user, leadId);
  return ok({ context: facts });
});
