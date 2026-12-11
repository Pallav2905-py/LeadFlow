import { handleRoute, ok } from "@/lib/api-response";
import { requireAdmin, requireUser } from "@/lib/permissions";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getAiStatus } from "@/services/ai-status.service";
import { testAiConnection } from "@/lib/llm";

/** GET /api/ai/health – configuration status (never returns secrets). */
export const GET = handleRoute(async () => {
  await requireUser();
  return ok({ status: getAiStatus() });
});

/** POST /api/ai/health – admin-only live connection test (one tiny request per AI engine). */
export const POST = handleRoute(async () => {
  const user = await requireAdmin();
  enforceRateLimit(`ai-test:${user.organizationId}`, 5, 60_000, "Please wait a minute before testing again.");
  return ok({ result: await testAiConnection() });
});
