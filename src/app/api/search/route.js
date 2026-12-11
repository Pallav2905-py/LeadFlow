import { handleRoute, ok } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { globalSearch } from "@/services/search.service";

/** GET /api/search?q= – command palette search across leads and calls. */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  return ok(await globalSearch(user, q));
});
