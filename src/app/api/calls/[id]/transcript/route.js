import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { transcriptSchema } from "@/lib/validation/call";
import { correctTranscript } from "@/services/transcript.service";
import { publicTranscript } from "@/lib/public-transcript";
import { loadCallForUser } from "@/services/call.service";

export const GET = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  const call = await loadCallForUser(user, id, { transcript: true });
  return ok({ transcript: publicTranscript(call.transcript) });
});

/**
 * Correct the automatically generated transcript. Transcripts cannot be created
 * by hand: they come from the recording (see /transcript/generate).
 */
export const PUT = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  const data = transcriptSchema.parse(await readJson(request));
  return ok({ transcript: publicTranscript(await correctTranscript(user, id, data)) });
});
