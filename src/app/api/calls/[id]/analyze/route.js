import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { analyzeRequestSchema } from "@/lib/validation/analysis";
import { analyzeCall } from "@/services/ai-analysis.service";

export const maxDuration = 300;

/**
 * POST /api/calls/:id/analyze – run Gemini conversation analysis.
 * The transcript is read from the database; the body only says whether to
 * force a fresh analysis ({ force: true } = Re-analyze).
 */
export const POST = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  const { force } = analyzeRequestSchema.parse(await readJson(request));
  const { analysis, cached } = await analyzeCall(user, id, { force });
  return ok({ analysis, cached });
});
