import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { profileSchema } from "@/lib/validation/auth";
import { updateProfile } from "@/services/user.service";

/** PUT /api/profile { name, email } */
export const PUT = handleRoute(async (request) => {
  const user = await requireUser();
  const data = profileSchema.parse(await readJson(request));
  return ok({ user: await updateProfile(user, data) });
});
