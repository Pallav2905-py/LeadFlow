import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { followUpQuerySchema, followUpSchema } from "@/lib/validation/follow-up";
import { createFollowUp, listFollowUps } from "@/services/follow-up.service";

export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const query = followUpQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return ok(await listFollowUps(user, query));
});

export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const data = followUpSchema.parse(await readJson(request));
  return ok({ followUp: await createFollowUp(user, data) }, 201);
});
