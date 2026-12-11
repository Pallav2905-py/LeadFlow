import { handleRoute, ok } from "@/lib/api-response";
import { assertObjectId, requireAdmin } from "@/lib/permissions";
import { deleteResult } from "@/services/research.service";

export const DELETE = handleRoute(async (_request, { params }) => {
  const user = await requireAdmin();
  const { id } = await params;
  assertObjectId(id, "Result");
  await deleteResult(user, id);
  return ok({ deleted: true });
});
