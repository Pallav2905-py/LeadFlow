import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { importPreviewSchema } from "@/lib/validation/lead";
import { previewImport } from "@/services/import.service";

/** POST /api/leads/import/preview – validate rows and detect duplicates. Nothing is saved. */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const body = importPreviewSchema.parse(await readJson(request));
  return ok(await previewImport(user, body));
});
