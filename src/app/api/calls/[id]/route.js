import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { callUpdateSchema } from "@/lib/validation/call";
import { deleteCall, getCall, updateCall } from "@/services/call.service";

export const GET = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  return ok({ call: await getCall(user, id) });
});

export const PUT = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  const data = callUpdateSchema.parse(await readJson(request));
  return ok({ call: await updateCall(user, id, data) });
});

export const DELETE = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  await deleteCall(user, id);
  return ok({ deleted: true });
});
