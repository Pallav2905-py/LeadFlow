import "server-only";
import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { isAdmin } from "@/lib/permissions";
import { deleteLeadsCascade } from "@/services/lead.service";

/** What the organization has stored (Settings → Data & privacy). */
export async function getDataSummary(user) {
  const where = { organizationId: user.organizationId };
  const [leads, calls, recordings, transcripts, analyses, followUps, sampleLeads] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.call.count({ where }),
    prisma.call.count({ where: { ...where, recording: { isSet: true } } }),
    prisma.transcript.count({ where }),
    prisma.aIAnalysis.count({ where }),
    prisma.followUp.count({ where }),
    prisma.lead.count({ where: { ...where, isSample: true } }),
  ]);
  return { leads, calls, recordings, transcripts, analyses, followUps, sampleLeads };
}

/** Remove the "[Sample]" records created by `npm run seed` (admin only). */
export async function deleteSampleData(user) {
  if (!isAdmin(user)) throw Errors.forbidden("Only admins can remove sample data.");
  const leads = await prisma.lead.findMany({
    where: { organizationId: user.organizationId, isSample: true },
    select: { id: true },
  });
  if (leads.length) await deleteLeadsCascade(user.organizationId, leads.map((l) => l.id));
  return { deletedLeads: leads.length };
}
