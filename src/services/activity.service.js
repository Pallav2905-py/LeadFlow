import "server-only";
import { prisma } from "@/lib/prisma";
import { leadRelationScope } from "@/lib/permissions";

/**
 * Activity = one entry in a lead's timeline and the dashboard feed.
 * Descriptions never contain transcript text or other sensitive content.
 */

/**
 * @param {{ organizationId: string, leadId: string, userId: string, type: string, description: string, metadata?: object }} data
 * @param {import("@prisma/client").Prisma.TransactionClient} [db]
 */
export function logActivity(data, db = prisma) {
  return db.activity.create({
    data: {
      organizationId: data.organizationId,
      leadId: data.leadId,
      userId: data.userId,
      type: data.type,
      description: data.description.slice(0, 500),
      metadata: data.metadata ?? undefined,
    },
  });
}

/** Insert several activities at once (imports, bulk updates). */
export function logActivities(list, db = prisma) {
  if (!list.length) return Promise.resolve({ count: 0 });
  return db.activity.createMany({
    data: list.map((a) => ({
      organizationId: a.organizationId,
      leadId: a.leadId,
      userId: a.userId,
      type: a.type,
      description: a.description.slice(0, 500),
      metadata: a.metadata ?? undefined,
    })),
  });
}

/** Timeline of one lead (caller must already have checked lead access). */
export function listLeadActivities(user, leadId, take = 100) {
  return prisma.activity.findMany({
    where: { leadId, organizationId: user.organizationId },
    orderBy: { createdAt: "desc" },
    take,
    include: { user: { select: { id: true, name: true } } },
  });
}

/** Most recent activity across the leads this user can see. */
export function listRecentActivity(user, take = 10) {
  return prisma.activity.findMany({
    where: {
      ...leadRelationScope(user),
      type: { in: ["LEAD_CREATED", "LEAD_IMPORTED", "AI_ANALYSIS", "FOLLOW_UP_COMPLETED", "STATUS_CHANGED", "CALL_LOGGED"] },
    },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      user: { select: { id: true, name: true } },
      lead: { select: { id: true, name: true } },
    },
  });
}
