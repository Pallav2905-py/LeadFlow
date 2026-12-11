import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { leadSchema, leadStatusSchema } from "@/lib/validation/lead";
import { changeLeadStatus, deleteLead, getLead, updateLead } from "@/services/lead.service";

export const GET = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Lead");
  return ok({ lead: await getLead(user, id) });
});

/** PUT = full update from the edit form. */
export const PUT = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Lead");
  const body = await readJson(request);
  const data = leadSchema.parse(body);
  const lead = await updateLead(user, id, data, { confirmDuplicate: body.confirmDuplicate === true });
  return ok({ lead });
});

/** PATCH = quick status change. */
export const PATCH = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Lead");
  const { status } = leadStatusSchema.parse(await readJson(request));
  return ok({ lead: await changeLeadStatus(user, id, status) });
});

export const DELETE = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Lead");
  await deleteLead(user, id);
  return ok({ deleted: true });
});
