import { handleRoute, ok } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { listCallPredictions, runPrediction } from "@/services/ra-cmf.service";

export const maxDuration = 120;

/** GET /api/calls/:id/ra-cmf – stored RA-CMF predictions of the call (newest first). */
export const GET = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  return ok({ predictions: await listCallPredictions(user, id) });
});

/** POST /api/calls/:id/ra-cmf – run the RA-CMF research model on this call (user-triggered). */
export const POST = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  return ok({ prediction: await runPrediction(user, id) }, 201);
});
