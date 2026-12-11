import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { generateTranscriptSchema } from "@/lib/validation/analysis";
import { generateTranscript } from "@/services/transcript.service";
import { publicTranscript } from "@/lib/public-transcript";

export const maxDuration = 300;

/**
 * POST /api/calls/:id/transcript/generate – transcribe the recording again.
 * Transcription normally starts automatically after upload; this is the
 * "Retry transcription" / "Re-transcribe" button.
 */
export const POST = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  const { replace } = generateTranscriptSchema.parse(await readJson(request));
  return ok({ transcript: publicTranscript(await generateTranscript(user, id, { replace })) });
});
