import { z } from "zod";
import { handleRoute, ok, readJson } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { completeFollowUpSchema, followUpUpdateSchema } from "@/lib/validation/follow-up";
import {
  completeFollowUp,
  deleteFollowUp,
  reopenFollowUp,
  updateFollowUp,
} from "@/services/follow-up.service";

/** PUT = edit the follow-up. */
export const PUT = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Follow-up");
  const data = followUpUpdateSchema.parse(await readJson(request));
  return ok({ followUp: await updateFollowUp(user, id, data) });
});

const actionSchema = z.object({ action: z.enum(["complete", "reopen"]) });

/** PATCH { action: "complete", completionNote? } or { action: "reopen" } */
export const PATCH = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Follow-up");
  const body = await readJson(request);
  const { action } = actionSchema.parse(body);
  if (action === "complete") {
    const { completionNote } = completeFollowUpSchema.parse(body);
    return ok({ followUp: await completeFollowUp(user, id, { completionNote }) });
  }
  return ok({ followUp: await reopenFollowUp(user, id) });
});

export const DELETE = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Follow-up");
  await deleteFollowUp(user, id);
  return ok({ deleted: true });
});
