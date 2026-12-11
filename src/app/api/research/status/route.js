import { handleRoute, ok } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { healthCheck } from "@/services/ra-cmf.service";

/** GET /api/research/status – RA-CMF endpoint status (never returns the URL). */
export const GET = handleRoute(async () => {
  await requireUser();
  return ok({ status: await healthCheck() });
});
