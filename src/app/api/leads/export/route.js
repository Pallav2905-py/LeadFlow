import Papa from "papaparse";
import { handleRoute } from "@/lib/api-response";
import { requireUser } from "@/lib/permissions";
import { leadQuerySchema } from "@/lib/validation/lead";
import { listLeadsForExport } from "@/services/lead.service";
import { LEAD_SOURCES, LEAD_STATUSES, READINESS, labelOf } from "@/constants";
import { csvSafe, csvResponse } from "@/lib/csv";

/** GET /api/leads/export?<same filters as the list> – CSV of matching leads. */
export const GET = handleRoute(async (request) => {
  const user = await requireUser();
  const query = leadQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const leads = await listLeadsForExport(user, query);
  const rows = leads.map((l) => ({
    Name: csvSafe(l.name),
    Email: csvSafe(l.email ?? ""),
    Phone: csvSafe(l.phone ?? ""),
    Company: csvSafe(l.company ?? ""),
    "Product interest": csvSafe(l.productInterest ?? ""),
    Source: labelOf(LEAD_SOURCES, l.source),
    Location: csvSafe(l.location ?? ""),
    Status: labelOf(LEAD_STATUSES, l.status),
    "Assigned rep": csvSafe(l.assignedTo?.name ?? ""),
    Readiness: l.latestReadiness ? labelOf(READINESS, l.latestReadiness) : "",
    "Readiness score": l.latestReadinessScore ?? "",
    "Last contacted": l.lastContactedAt ? l.lastContactedAt.toISOString() : "",
    Created: l.createdAt.toISOString(),
  }));
  return csvResponse(Papa.unparse(rows), `leadflow-leads-${new Date().toISOString().slice(0, 10)}.csv`);
});
