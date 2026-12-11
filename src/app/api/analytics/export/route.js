import Papa from "papaparse";
import { format } from "date-fns";
import { handleRoute } from "@/lib/api-response";
import { isAdmin, requireUser } from "@/lib/permissions";
import { csvResponse, csvSafe } from "@/lib/csv";
import { analyticsQuerySchema } from "@/lib/validation/lead";
import { analyticsToCsvRows, getAnalytics, resolveRange } from "@/services/analytics.service";

/** GET /api/analytics/export?range=&from=&to=&rep= – the analytics tables as CSV (from real data). */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const query = analyticsQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const range = resolveRange(query);
  const data = await getAnalytics(user, range, isAdmin(user) ? query.rep : undefined);
  const rows = analyticsToCsvRows(data).map((r) => ({ Section: csvSafe(r.section), Category: csvSafe(r.category), Value: r.value }));
  const csv = Papa.unparse(rows);
  return csvResponse(csv, `leadflow-analytics-${format(range.start, "yyyyMMdd")}-${format(range.end, "yyyyMMdd")}.csv`);
});
