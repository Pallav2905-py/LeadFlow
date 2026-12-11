import { handleRoute, ok } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { getNotifications } from "@/services/follow-up.service";

/** GET /api/notifications – the current user's overdue and due-today follow-ups. */
export const GET = handleRoute(async () => {
  const user = await requireUser();
  return ok(await getNotifications(user));
});
