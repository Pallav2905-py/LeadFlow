import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireAdmin, requireUser } from "@/lib/permissions";
import { createUserSchema } from "@/lib/validation/auth";
import { createUser, listAssignableUsers } from "@/services/user.service";

/** GET /api/users – active teammates (for assignee pickers). */
export const GET = handleRoute(async () => {
  const user = await requireUser();
  return ok({ users: await listAssignableUsers(user) });
});

/** POST /api/users – ADMIN adds a teammate with a temporary password. */
export const POST = handleRoute(async (request) => {
  const admin = await requireAdmin();
  const data = createUserSchema.parse(await readJson(request));
  return ok({ user: await createUser(admin, data) }, 201);
});
