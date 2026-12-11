import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { bulkLeadSchema } from "@/lib/validation/lead";
import { bulkUpdateLeads } from "@/services/lead.service";

/** POST /api/leads/bulk  { action: "assign"|"status"|"delete", ids, ... } */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const input = bulkLeadSchema.parse(await readJson(request));
  return ok(await bulkUpdateLeads(user, input));
});
