import fs from "node:fs/promises";
import path from "node:path";
import { handleRoute } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";

/** GET /api/research/template – the empty results template from docs/. */
export const GET = handleRoute(async () => {
  await requireUser();
  const text = await fs.readFile(path.join(process.cwd(), "docs", "research-results-template.json"), "utf8");
  return new Response(text, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="research-results-template.json"',
      "Cache-Control": "no-store",
    },
  });
});
