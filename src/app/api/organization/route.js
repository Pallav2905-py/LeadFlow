import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireAdmin } from "@/lib/permissions";
import { organizationSchema } from "@/lib/validation/auth";
import { updateOrganization } from "@/services/user.service";

/** PUT /api/organization { name } – ADMIN only. */
export const PUT = handleRoute(async (request) => {
  const admin = await requireAdmin();
  const data = organizationSchema.parse(await readJson(request));
  return ok({ organization: await updateOrganization(admin, data) });
});
