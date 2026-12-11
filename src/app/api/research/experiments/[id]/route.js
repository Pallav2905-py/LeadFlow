import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireAdmin } from "@/lib/permissions";
import { experimentUpdateSchema } from "@/lib/validation/research";
import { updateExperiment } from "@/services/research.service";

/** PATCH /api/research/experiments/:id { status } – ADMIN only. */
export const PATCH = handleRoute(async (request, { params }) => {
  const user = await requireAdmin();
  const { id } = await params;
  assertObjectId(id, "Experiment");
  const data = experimentUpdateSchema.parse(await readJson(request));
  return ok({ experiment: await updateExperiment(user, id, data) });
});
