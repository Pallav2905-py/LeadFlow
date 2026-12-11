import { handleRoute, ok } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { searchLeadOptions } from "@/services/lead.service";

/** GET /api/leads/options?q= – small list for lead pickers. */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  return ok({ leads: await searchLeadOptions(user, q) });
});
