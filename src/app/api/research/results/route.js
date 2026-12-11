import { handleRoute, ok } from "@/lib/api-response";
import { AppError } from "@/lib/errors";
import { requireAdmin, requireUser } from "@/lib/permissions";
import { listResults, uploadResults } from "@/services/research.service";

const MAX_BYTES = 1024 * 1024;

export const GET = handleRoute(async () => {
  const user = await requireUser();
  return ok({ results: await listResults(user) });
});

/** POST /api/research/results – multipart "file" with the results JSON (ADMIN only). */
export const POST = handleRoute(async (request) => {
  const user = await requireAdmin();
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new AppError("INVALID_FORM", "Upload the results file as multipart form data.", 400);
  }
  const file = form.get("file");
  if (!file || typeof file.text !== "function") throw new AppError("NO_FILE", "Choose a results .json file.", 400);
  if (!String(file.name).toLowerCase().endsWith(".json")) throw new AppError("UNSUPPORTED_FILE", "Upload a .json file.", 415);
  if (file.size > MAX_BYTES) throw new AppError("FILE_TOO_LARGE", "Results files are limited to 1 MB.", 413);
  let json;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new AppError("INVALID_JSON", "The file is not valid JSON.", 400);
  }
  return ok(await uploadResults(user, json), 201);
});
