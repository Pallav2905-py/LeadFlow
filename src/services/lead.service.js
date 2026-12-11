import "server-only";
import { prisma } from "@/lib/prisma";
import { escapeRegex } from "@/lib/query";
import { Errors } from "@/lib/errors";
import { assertLeadAccess, isAdmin, leadScope } from "@/lib/permissions";
import { normalizePhone } from "@/lib/validation/common";
import { deleteFile } from "@/lib/storage";
import { labelOf, LEAD_STATUSES } from "@/constants";
import { logActivities, logActivity } from "@/services/activity.service";
import { assertAssignableUser } from "@/services/user.service";

const LEAD_LIST_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  company: true,
  source: true,
  status: true,
  assignedToId: true,
  lastContactedAt: true,
  latestReadiness: true,
  latestReadinessScore: true,
  createdAt: true,
  assignedTo: { select: { id: true, name: true } },
};

/** Build the Prisma where clause for the leads list. */
export function buildLeadWhere(user, query = {}) {
  const and = [leadScope(user)];

  if (query.q) {
    const q = escapeRegex(query.q);
    const or = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
    ];
    const digits = query.q.replace(/\D/g, "");
    if (digits.length >= 3) or.push({ phoneNormalized: { contains: digits } });
    and.push({ OR: or });
  }
  if (query.status) and.push({ status: query.status });
  if (query.source) and.push({ source: query.source });
  if (query.readiness === "NONE") {
    and.push({ OR: [{ latestReadiness: null }, { latestReadiness: { isSet: false } }] });
  } else if (query.readiness) {
    and.push({ latestReadiness: query.readiness });
  }
  if (query.assignedTo === "unassigned") {
    and.push({ OR: [{ assignedToId: null }, { assignedToId: { isSet: false } }] });
  } else if (query.assignedTo === "me") {
    and.push({ assignedToId: user.id });
  } else if (query.assignedTo) {
    and.push({ assignedToId: query.assignedTo });
  }
  return { AND: and };
}

function buildOrderBy(sort, dir) {
  switch (sort) {
    case "name":
      return [{ name: dir }, { createdAt: "desc" }];
    case "lastContactedAt":
      return [{ lastContactedAt: dir }, { createdAt: "desc" }];
    case "readiness":
      return [{ latestReadinessScore: dir }, { createdAt: "desc" }];
    default:
      return [{ createdAt: dir }];
  }
}

/** Paginated, filtered, sorted leads for the list page. */
export async function listLeads(user, query) {
  const where = buildLeadWhere(user, query);
  const [total, items] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: buildOrderBy(query.sort, query.dir),
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: LEAD_LIST_SELECT,
    }),
  ]);
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

/** All leads matching the filters, for CSV export (capped for safety). */
export function listLeadsForExport(user, query) {
  return prisma.lead.findMany({
    where: buildLeadWhere(user, query),
    orderBy: buildOrderBy(query.sort, query.dir),
    take: 10000,
    select: {
      ...LEAD_LIST_SELECT,
      productInterest: true,
      location: true,
      notes: true,
    },
  });
}

/** One lead with everything the detail page header and info card need. */
export async function getLead(user, id) {
  const lead = await prisma.lead.findFirst({
    where: { id, ...leadScope(user) },
    include: {
      assignedTo: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      _count: { select: { calls: true } },
    },
  });
  if (!lead) throw Errors.notFound("Lead");
  return lead;
}

/** Load a lead for a mutation and enforce access. */
async function loadLeadForWrite(user, id) {
  const lead = await prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
  assertLeadAccess(user, lead);
  return lead;
}

/** Leads in the organization with the same email or normalized phone. */
export async function findDuplicateLeads(user, { email, phone, excludeId }) {
  const or = [];
  if (email) or.push({ email: email.toLowerCase() });
  const normalized = normalizePhone(phone);
  if (normalized) or.push({ phoneNormalized: normalized });
  if (!or.length) return [];
  return prisma.lead.findMany({
    where: {
      organizationId: user.organizationId,
      OR: or,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true, email: true, phone: true, company: true },
    take: 5,
  });
}

/** Sales reps may only assign leads to themselves or leave them unassigned. */
async function checkAssignment(user, assignedToId) {
  if (!assignedToId) return;
  if (!isAdmin(user) && assignedToId !== user.id) {
    throw Errors.forbidden("Sales reps can assign leads only to themselves.");
  }
  await assertAssignableUser(user, assignedToId);
}

function leadData(data) {
  return {
    name: data.name,
    email: data.email,
    phone: data.phone,
    phoneNormalized: normalizePhone(data.phone),
    company: data.company,
    productInterest: data.productInterest,
    source: data.source,
    location: data.location,
    notes: data.notes,
    status: data.status,
    assignedToId: data.assignedToId ?? null,
  };
}

/**
 * Create a lead. If a lead with the same email/phone exists and the user has
 * not confirmed, a 409 with the duplicates is returned so the form can warn.
 */
export async function createLead(user, data, { confirmDuplicate = false } = {}) {
  await checkAssignment(user, data.assignedToId);
  if (!confirmDuplicate) {
    const duplicates = await findDuplicateLeads(user, data);
    if (duplicates.length) {
      throw Errors.conflict("A lead with the same email or phone already exists.", {
        duplicates: duplicates.map((d) => ({ id: d.id, name: d.name, email: d.email, phone: d.phone })),
      });
    }
  }
  return prisma.$transaction(async (tx) => {
    const lead = await tx.lead.create({
      data: { ...leadData(data), organizationId: user.organizationId, createdById: user.id },
    });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: lead.id,
        userId: user.id,
        type: "LEAD_CREATED",
        description: `Lead created by ${user.name}`,
      },
      tx
    );
    return lead;
  });
}

/** Update all editable fields. Status changes get their own timeline entry. */
export async function updateLead(user, id, data, { confirmDuplicate = false } = {}) {
  const lead = await loadLeadForWrite(user, id);
  if (data.assignedToId !== lead.assignedToId) await checkAssignment(user, data.assignedToId);
  if (!confirmDuplicate) {
    const duplicates = await findDuplicateLeads(user, { ...data, excludeId: id });
    const emailChanged = (data.email ?? null) !== (lead.email ?? null);
    const phoneChanged = normalizePhone(data.phone) !== (lead.phoneNormalized ?? null);
    if (duplicates.length && (emailChanged || phoneChanged)) {
      throw Errors.conflict("Another lead already uses this email or phone.", {
        duplicates: duplicates.map((d) => ({ id: d.id, name: d.name, email: d.email, phone: d.phone })),
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.lead.update({ where: { id }, data: leadData(data) });
    const base = { organizationId: user.organizationId, leadId: id, userId: user.id };
    if (lead.status !== data.status) {
      await logActivity(
        {
          ...base,
          type: "STATUS_CHANGED",
          description: `Status changed from ${labelOf(LEAD_STATUSES, lead.status)} to ${labelOf(LEAD_STATUSES, data.status)}`,
          metadata: { from: lead.status, to: data.status },
        },
        tx
      );
    }
    await logActivity({ ...base, type: "LEAD_UPDATED", description: `Lead details updated by ${user.name}` }, tx);
    return updated;
  });
}

/** Quick status change (row menu, lead header, AI suggestion confirmed by the user). */
export async function changeLeadStatus(user, id, status) {
  const lead = await loadLeadForWrite(user, id);
  if (lead.status === status) return lead;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.lead.update({ where: { id }, data: { status } });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: id,
        userId: user.id,
        type: "STATUS_CHANGED",
        description: `Status changed from ${labelOf(LEAD_STATUSES, lead.status)} to ${labelOf(LEAD_STATUSES, status)}`,
        metadata: { from: lead.status, to: status },
      },
      tx
    );
    return updated;
  });
}

export function canDeleteLead(user, lead) {
  return isAdmin(user) || (lead.assignedToId && lead.assignedToId === user.id);
}

/**
 * Delete leads and everything linked to them, then remove recording files.
 * Children are deleted explicitly (clearer than relying on emulated cascades).
 */
export async function deleteLeadsCascade(organizationId, leadIds) {
  const calls = await prisma.call.findMany({
    where: { organizationId, leadId: { in: leadIds } },
    select: { id: true, recording: true },
  });
  const callIds = calls.map((c) => c.id);
  await prisma.$transaction([
    prisma.activity.deleteMany({ where: { organizationId, leadId: { in: leadIds } } }),
    prisma.followUp.deleteMany({ where: { organizationId, leadId: { in: leadIds } } }),
    prisma.leadScore.deleteMany({ where: { organizationId, leadId: { in: leadIds } } }),
    prisma.aIAnalysis.deleteMany({ where: { organizationId, leadId: { in: leadIds } } }),
    prisma.transcript.deleteMany({ where: { organizationId, callId: { in: callIds } } }),
    prisma.call.deleteMany({ where: { organizationId, id: { in: callIds } } }),
    prisma.lead.deleteMany({ where: { organizationId, id: { in: leadIds } } }),
  ]);
  // Files are removed after the database commit; a failure here only leaves an orphan file.
  await Promise.allSettled(
    calls.filter((c) => c.recording?.storageKey).map((c) => deleteFile(c.recording.storageKey))
  );
}

export async function deleteLead(user, id) {
  const lead = await loadLeadForWrite(user, id);
  if (!canDeleteLead(user, lead)) throw Errors.forbidden("Only admins or the assigned rep can delete this lead.");
  await deleteLeadsCascade(user.organizationId, [id]);
}

/** Bulk assign / change status / delete. Only leads the user can access are touched. */
export async function bulkUpdateLeads(user, input) {
  const leads = await prisma.lead.findMany({
    where: { id: { in: input.ids }, ...leadScope(user) },
    select: { id: true, status: true, assignedToId: true },
  });
  const ids = leads.map((l) => l.id);
  if (!ids.length) return { count: 0 };

  if (input.action === "delete") {
    if (!isAdmin(user)) throw Errors.forbidden("Only admins can bulk delete leads.");
    await deleteLeadsCascade(user.organizationId, ids);
    return { count: ids.length };
  }

  if (input.action === "assign") {
    await checkAssignment(user, input.assignedToId);
    await prisma.lead.updateMany({
      where: { id: { in: ids }, organizationId: user.organizationId },
      data: { assignedToId: input.assignedToId ?? null },
    });
    await logActivities(
      ids.map((leadId) => ({
        organizationId: user.organizationId,
        leadId,
        userId: user.id,
        type: "LEAD_UPDATED",
        description: input.assignedToId ? "Lead reassigned (bulk action)" : "Lead unassigned (bulk action)",
      }))
    );
    return { count: ids.length };
  }

  // action === "status"
  const changing = leads.filter((l) => l.status !== input.status);
  await prisma.lead.updateMany({
    where: { id: { in: changing.map((l) => l.id) }, organizationId: user.organizationId },
    data: { status: input.status },
  });
  await logActivities(
    changing.map((l) => ({
      organizationId: user.organizationId,
      leadId: l.id,
      userId: user.id,
      type: "STATUS_CHANGED",
      description: `Status changed from ${labelOf(LEAD_STATUSES, l.status)} to ${labelOf(LEAD_STATUSES, input.status)}`,
      metadata: { from: l.status, to: input.status },
    }))
  );
  return { count: changing.length };
}

export async function addLeadNote(user, leadId, text) {
  await loadLeadForWrite(user, leadId);
  return logActivity({
    organizationId: user.organizationId,
    leadId,
    userId: user.id,
    type: "NOTE_ADDED",
    description: `Note added by ${user.name}`,
    // The note itself lives in metadata so long notes are not truncated.
    metadata: { note: text },
  });
}

/** Small list for comboboxes (lead pickers). */
export function searchLeadOptions(user, q, take = 20) {
  const and = [leadScope(user)];
  if (q) {
    const safe = escapeRegex(q);
    and.push({
      OR: [
        { name: { contains: safe, mode: "insensitive" } },
        { company: { contains: safe, mode: "insensitive" } },
        { email: { contains: safe, mode: "insensitive" } },
      ],
    });
  }
  return prisma.lead.findMany({
    where: { AND: and },
    orderBy: { updatedAt: "desc" },
    take,
    select: { id: true, name: true, company: true, status: true },
  });
}
