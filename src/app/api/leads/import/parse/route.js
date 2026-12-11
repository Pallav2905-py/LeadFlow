import { handleRoute, ok } from "@/lib/api-response";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/permissions";
import { IMPORT_FIELDS, MAX_IMPORT_ROWS, parseImportFile } from "@/services/import.service";

/** POST /api/leads/import/parse – multipart "file" (CSV/XLSX). Returns columns, rows and a suggested mapping. */
export const POST = handleRoute(async (request) => {
  await requireUser();
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new AppError("INVALID_FORM", "Upload the file as multipart form data.", 400);
  }
  const parsed = await parseImportFile(form.get("file"));
  return ok({
    ...parsed,
    fields: IMPORT_FIELDS.map(({ key, label, required }) => ({ key, label, required: Boolean(required) })),
    maxRows: MAX_IMPORT_ROWS,
  });
});
