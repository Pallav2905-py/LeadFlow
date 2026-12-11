import { handleRoute, ok } from "@/lib/api-response";
import { requireAdmin } from "@/lib/permissions";
import { deleteSampleData } from "@/services/data.service";

/** DELETE /api/sample-data – admin removes the seeded "[Sample]" leads and everything linked to them. */
export const DELETE = handleRoute(async () => {
  const user = await requireAdmin();
  return ok(await deleteSampleData(user));
});
