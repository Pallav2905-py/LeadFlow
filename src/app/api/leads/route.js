import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { leadQuerySchema, leadSchema } from "@/lib/validation/lead";
import { createLead, listLeads } from "@/services/lead.service";

/** GET /api/leads?q=&status=&source=&readiness=&assignedTo=&sort=&dir=&page=&pageSize= */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const query = leadQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return ok(await listLeads(user, query));
});

/** POST /api/leads  body: lead fields + optional confirmDuplicate */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const body = await readJson(request);
  const data = leadSchema.parse(body);
  const lead = await createLead(user, data, { confirmDuplicate: body.confirmDuplicate === true });
  return ok({ lead }, 201);
});
