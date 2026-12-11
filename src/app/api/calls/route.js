import { handleRoute, ok, readJson } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { callQuerySchema, callSchema } from "@/lib/validation/call";
import { createCall, listCalls } from "@/services/call.service";

/** GET /api/calls?q=&outcome=&language=&analysis=&from=&to=&leadId=&page= */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const query = callQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return ok(await listCalls(user, query));
});

/** POST /api/calls – log a call (the recording is uploaded separately). */
export const POST = handleRoute(async (request) => {
  const user = await requireUser();
  const data = callSchema.parse(await readJson(request));
  const { call, suggestContacted } = await createCall(user, data);
  return ok({ call, suggestContacted }, 201);
});
