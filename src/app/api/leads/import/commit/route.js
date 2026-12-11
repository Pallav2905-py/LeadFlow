import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { importCommitSchema } from "@/lib/validation/lead";
import { commitImport } from "@/services/import.service";

export const maxDuration = 120;

/** POST /api/leads/import/commit – create the leads (rows are validated again here). */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const body = importCommitSchema.parse(await readJson(request));
  return ok(await commitImport(user, body), 201);
});
