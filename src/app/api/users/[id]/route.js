import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireAdmin } from "@/lib/permissions";
import { updateUserSchema } from "@/lib/validation/auth";
import { updateUser } from "@/services/user.service";

/** PATCH /api/users/:id { role?, isActive? } – ADMIN only. */
export const PATCH = handleRoute(async (request, { params }) => {
  const admin = await requireAdmin();
  const { id } = await params;
  assertObjectId(id, "User");
  const data = updateUserSchema.parse(await readJson(request));
  return ok({ user: await updateUser(admin, id, data) });
});
