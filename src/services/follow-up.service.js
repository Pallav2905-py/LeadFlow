import "server-only";
import { endOfDay, startOfDay, addDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { escapeRegex } from "@/lib/query";
import { Errors } from "@/lib/errors";
import { assertLeadAccess, isAdmin, leadRelationScope } from "@/lib/permissions";
import { labelOf, FOLLOW_UP_TYPES } from "@/constants";
import { logActivity } from "@/services/activity.service";
import { assertAssignableUser } from "@/services/user.service";

/**
 * "Overdue" is never stored: it is a PENDING follow-up whose dueAt < now.
 * Day boundaries use the server's local time zone (the same machine in local dev).
 */

const INCLUDE = {
  lead: { select: { id: true, name: true, company: true } },
  assignedTo: { select: { id: true, name: true } },
  call: { select: { id: true, callNumber: true } },
};

/** Date-range filters for each tab. */
function tabFilter(tab, now = new Date()) {
  switch (tab) {
    case "overdue":
      return { status: "PENDING", dueAt: { lt: now } };
    case "upcoming":
      return { status: "PENDING", dueAt: { gt: endOfDay(now) } };
    case "completed":
      return { status: "COMPLETED" };
    case "today":
    default:
      return { status: "PENDING", dueAt: { gte: now, lte: endOfDay(now) } };
  }
}

function baseWhere(user, query) {
  const and = [leadRelationScope(user)];
  if (query.rep === "me") and.push({ assignedToId: user.id });
  else if (query.rep) and.push({ assignedToId: query.rep });
  if (query.type) and.push({ type: query.type });
  if (query.priority) and.push({ priority: query.priority });
  if (query.q) and.push({ lead: { is: { name: { contains: escapeRegex(query.q), mode: "insensitive" } } } });
  if (query.from) and.push({ dueAt: { gte: startOfDay(new Date(`${query.from}T00:00:00`)) } });
  if (query.to) and.push({ dueAt: { lte: endOfDay(new Date(`${query.to}T00:00:00`)) } });
  return and;
}

/** Follow-ups for one tab plus the counts shown on every tab. */
export async function listFollowUps(user, query) {
  const now = new Date();
  const and = baseWhere(user, query);
  const tabs = ["today", "upcoming", "overdue", "completed"];
  const [items, ...counts] = await Promise.all([
    prisma.followUp.findMany({
      where: { AND: [...and, tabFilter(query.tab, now)] },
      orderBy: query.tab === "completed" ? { completedAt: "desc" } : { dueAt: "asc" },
      take: 300,
      include: INCLUDE,
    }),
    ...tabs.map((tab) => prisma.followUp.count({ where: { AND: [...and, tabFilter(tab, now)] } })),
  ]);
  return { items, counts: Object.fromEntries(tabs.map((t, i) => [t, counts[i]])) };
}

/** Pending follow-ups in a 7-day window, for the week view. */
export function listWeekFollowUps(user, query, weekStart) {
  const and = baseWhere(user, query);
  return prisma.followUp.findMany({
    where: { AND: [...and, { dueAt: { gte: weekStart, lt: addDays(weekStart, 7) } }] },
    orderBy: { dueAt: "asc" },
    include: INCLUDE,
  });
}

/** Follow-ups of one lead (pending first, then completed). */
export function listLeadFollowUps(user, leadId) {
  return prisma.followUp.findMany({
    where: { leadId, ...leadRelationScope(user) },
    orderBy: [{ status: "desc" }, { dueAt: "asc" }],
    include: INCLUDE,
  });
}

async function loadFollowUp(user, id) {
  const followUp = await prisma.followUp.findFirst({
    where: { id, ...leadRelationScope(user) },
    include: INCLUDE,
  });
  if (!followUp) throw Errors.notFound("Follow-up");
  return followUp;
}

async function validateLinks(user, { leadId, callId, assignedToId }) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId: user.organizationId },
    select: { id: true, organizationId: true, assignedToId: true, name: true },
  });
  assertLeadAccess(user, lead);
  if (assignedToId && assignedToId !== user.id) {
    if (!isAdmin(user)) throw Errors.forbidden("Sales reps can assign follow-ups only to themselves.");
    await assertAssignableUser(user, assignedToId);
  }
  if (callId) {
    const call = await prisma.call.findFirst({
      where: { id: callId, leadId, organizationId: user.organizationId },
      select: { id: true },
    });
    if (!call) throw Errors.badRequest("The linked call does not belong to this lead.");
  }
  return lead;
}

export async function createFollowUp(user, data) {
  const assignedToId = data.assignedToId ?? user.id;
  await validateLinks(user, { ...data, assignedToId });
  return prisma.$transaction(async (tx) => {
    const followUp = await tx.followUp.create({
      data: {
        organizationId: user.organizationId,
        leadId: data.leadId,
        callId: data.callId ?? null,
        assignedToId,
        createdById: user.id,
        dueAt: data.dueAt,
        type: data.type,
        priority: data.priority,
        notes: data.notes,
        status: "PENDING",
        completedAt: null,
      },
      include: INCLUDE,
    });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: data.leadId,
        userId: user.id,
        type: "FOLLOW_UP_CREATED",
        description: `${labelOf(FOLLOW_UP_TYPES, data.type)} follow-up scheduled for ${followUp.assignedTo.name}`,
        metadata: { followUpId: followUp.id, dueAt: data.dueAt.toISOString() },
      },
      tx
    );
    return followUp;
  });
}

export async function updateFollowUp(user, id, data) {
  const existing = await loadFollowUp(user, id);
  const assignedToId = data.assignedToId ?? existing.assignedToId;
  if (assignedToId !== existing.assignedToId) {
    await validateLinks(user, { leadId: existing.leadId, callId: data.callId, assignedToId });
  } else if (data.callId) {
    await validateLinks(user, { leadId: existing.leadId, callId: data.callId, assignedToId: null });
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.followUp.update({
      where: { id },
      data: {
        assignedToId,
        dueAt: data.dueAt,
        type: data.type,
        priority: data.priority,
        notes: data.notes,
        callId: data.callId ?? null,
      },
      include: INCLUDE,
    });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: existing.leadId,
        userId: user.id,
        type: "LEAD_UPDATED",
        description: `Follow-up updated (${labelOf(FOLLOW_UP_TYPES, data.type)})`,
        metadata: { followUpId: id },
      },
      tx
    );
    return updated;
  });
}

export async function completeFollowUp(user, id, { completionNote }) {
  const existing = await loadFollowUp(user, id);
  if (existing.status === "COMPLETED") return existing;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.followUp.update({
      where: { id },
      data: { status: "COMPLETED", completedAt: new Date(), completionNote },
      include: INCLUDE,
    });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: existing.leadId,
        userId: user.id,
        type: "FOLLOW_UP_COMPLETED",
        description: `${labelOf(FOLLOW_UP_TYPES, existing.type)} follow-up completed`,
        metadata: { followUpId: id, ...(completionNote ? { note: completionNote } : {}) },
      },
      tx
    );
    return updated;
  });
}

export async function reopenFollowUp(user, id) {
  const existing = await loadFollowUp(user, id);
  if (existing.status === "PENDING") return existing;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.followUp.update({
      where: { id },
      data: { status: "PENDING", completedAt: null, completionNote: null },
      include: INCLUDE,
    });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: existing.leadId,
        userId: user.id,
        type: "LEAD_UPDATED",
        description: `${labelOf(FOLLOW_UP_TYPES, existing.type)} follow-up reopened`,
        metadata: { followUpId: id },
      },
      tx
    );
    return updated;
  });
}

export async function deleteFollowUp(user, id) {
  const existing = await loadFollowUp(user, id);
  if (!isAdmin(user) && existing.assignedToId !== user.id && existing.createdById !== user.id) {
    throw Errors.forbidden("You can delete only your own follow-ups.");
  }
  await prisma.followUp.delete({ where: { id } });
}

/** Bell: the current user's overdue and due-today follow-ups. */
export async function getNotifications(user) {
  const where = {
    organizationId: user.organizationId,
    assignedToId: user.id,
    status: "PENDING",
    dueAt: { lte: endOfDay(new Date()) },
  };
  const [count, items] = await Promise.all([
    prisma.followUp.count({ where }),
    prisma.followUp.findMany({ where, orderBy: { dueAt: "asc" }, take: 15, include: INCLUDE }),
  ]);
  const now = new Date();
  return {
    count,
    items: items.map((f) => ({
      id: f.id,
      type: f.type,
      priority: f.priority,
      dueAt: f.dueAt,
      overdue: f.dueAt < now,
      lead: f.lead,
      notes: f.notes,
    })),
  };
}

/** Dashboard reminders: overdue and the next 7 days. */
export async function getReminders(user) {
  const now = new Date();
  const scope = leadRelationScope(user);
  const [overdue, upcoming] = await Promise.all([
    prisma.followUp.findMany({
      where: { ...scope, status: "PENDING", dueAt: { lt: now } },
      orderBy: { dueAt: "asc" },
      take: 6,
      include: INCLUDE,
    }),
    prisma.followUp.findMany({
      where: { ...scope, status: "PENDING", dueAt: { gte: now, lte: addDays(now, 7) } },
      orderBy: { dueAt: "asc" },
      take: 6,
      include: INCLUDE,
    }),
  ]);
  return { overdue, upcoming };
}
