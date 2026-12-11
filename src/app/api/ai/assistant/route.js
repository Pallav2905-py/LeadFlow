import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { assistantRequestSchema } from "@/lib/validation/analysis";
import { askAssistant } from "@/services/assistant.service";

export const maxDuration = 120;

/** POST /api/ai/assistant – grounded Q&A about one lead (user-triggered). */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const body = assistantRequestSchema.parse(await readJson(request));
  return ok({ reply: await askAssistant(user, body) });
});
