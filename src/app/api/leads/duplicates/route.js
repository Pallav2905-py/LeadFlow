import { handleRoute, ok } from "@/lib/api-response";
import { isObjectId, requireUser } from "@/lib/permissions";
import { findDuplicateLeads } from "@/services/lead.service";

/**
 * GET /api/leads/duplicates?email=&phone=&excludeId=
 * Pre-save check used by the lead form to warn about possible duplicates.
 */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const params = request.nextUrl.searchParams;
  const email = (params.get("email") ?? "").trim().toLowerCase().slice(0, 254) || null;
  const phone = (params.get("phone") ?? "").trim().slice(0, 25) || null;
  const excludeId = params.get("excludeId");
  const duplicates = await findDuplicateLeads(user, {
    email,
    phone,
    excludeId: isObjectId(excludeId) ? excludeId : undefined,
  });
  return ok({ duplicates: duplicates.map((d) => ({ id: d.id, name: d.name, email: d.email, phone: d.phone })) });
});
