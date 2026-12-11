import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { changePasswordSchema } from "@/lib/validation/auth";
import { changePassword } from "@/services/user.service";

/** POST /api/profile/password { currentPassword, newPassword, confirmPassword } */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  enforceRateLimit(`password:${user.id}`, LIMITS.login.limit, LIMITS.login.windowMs);
  const data = changePasswordSchema.parse(await readJson(request));
  await changePassword(user, data);
  return ok({ changed: true });
});
