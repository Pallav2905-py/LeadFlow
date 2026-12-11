import { handleRoute, ok } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { markAnalysisReviewed } from "@/services/ai-analysis.service";

/** POST /api/ai/analyses/:id/review – a person confirms they reviewed the AI output. */
export const POST = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Analysis");
  return ok({ analysis: await markAnalysisReviewed(user, id) });
});
