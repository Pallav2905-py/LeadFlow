import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { noteSchema } from "@/lib/validation/lead";
import { addLeadNote } from "@/services/lead.service";

/** POST /api/leads/:id/notes  { text } – adds a note to the lead's timeline. */
export const POST = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Lead");
  const { text } = noteSchema.parse(await readJson(request));
  return ok({ activity: await addLeadNote(user, id, text) }, 201);
});
