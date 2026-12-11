import "server-only";
import { prisma } from "@/lib/prisma";
import { escapeRegex } from "@/lib/query";
import { leadRelationScope, leadScope } from "@/lib/permissions";
import { formatCallId } from "@/constants";

/** Global search (command palette): leads and calls the user can access. */
export async function globalSearch(user, rawQuery) {
  const q = rawQuery.trim();
  if (q.length < 2) return { leads: [], calls: [] };
  const safe = escapeRegex(q);
  const digits = q.replace(/\D/g, "");

  const leadOr = [
    { name: { contains: safe, mode: "insensitive" } },
    { email: { contains: safe, mode: "insensitive" } },
    { company: { contains: safe, mode: "insensitive" } },
  ];
  if (digits.length >= 3) leadOr.push({ phoneNormalized: { contains: digits } });

  const callOr = [{ lead: { is: { name: { contains: safe, mode: "insensitive" } } } }];
  const callNumber = q.match(/^(?:cl-?)?(\d{3,})$/i);
  if (callNumber) callOr.push({ callNumber: Number(callNumber[1]) });

  const [leads, calls] = await Promise.all([
    prisma.lead.findMany({
      where: { AND: [leadScope(user), { OR: leadOr }] },
      take: 6,
      orderBy: { updatedAt: "desc" },
      select: { id: true, name: true, company: true, email: true, status: true },
    }),
    prisma.call.findMany({
      where: { AND: [leadRelationScope(user), { OR: callOr }] },
      take: 5,
      orderBy: { callDate: "desc" },
      select: { id: true, callNumber: true, callDate: true, outcome: true, lead: { select: { name: true } } },
    }),
  ]);
  return {
    leads,
    calls: calls.map((c) => ({ ...c, displayId: formatCallId(c.callNumber) })),
  };
}
