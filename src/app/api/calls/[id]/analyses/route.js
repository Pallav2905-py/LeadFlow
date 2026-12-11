import { handleRoute, ok } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { listCallAnalyses } from "@/services/ai-analysis.service";

export const GET = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  return ok({ analyses: await listCallAnalyses(user, id) });
});
