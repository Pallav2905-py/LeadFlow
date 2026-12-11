import "server-only";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { isAdmin } from "@/lib/permissions";

const BCRYPT_COST = 11;
const PUBLIC_USER = { id: true, name: true, email: true, role: true, isActive: true, createdAt: true };

/** Create an organization and its first ADMIN user. */
export async function registerOrganization({ name, organizationName, email, password }) {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw Errors.conflict("An account with this email already exists.");

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  return prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({ data: { name: organizationName } });
    return tx.user.create({
      data: { organizationId: organization.id, name, email, passwordHash, role: "ADMIN" },
      select: PUBLIC_USER,
    });
  });
}

/** All users in the organization (for the Team tab and assignee pickers). */
export function listUsers(user, { activeOnly = false } = {}) {
  return prisma.user.findMany({
    where: { organizationId: user.organizationId, ...(activeOnly ? { isActive: true } : {}) },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: PUBLIC_USER,
  });
}

/** Lightweight list of active users for dropdowns. */
export function listAssignableUsers(user) {
  return prisma.user.findMany({
    where: { organizationId: user.organizationId, isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, role: true },
  });
}

/** ADMIN adds a teammate with a temporary password. */
export async function createUser(admin, { name, email, password, role }) {
  if (!isAdmin(admin)) throw Errors.forbidden("Only admins can add users.");
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw Errors.conflict("An account with this email already exists.");
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  return prisma.user.create({
    data: { organizationId: admin.organizationId, name, email, passwordHash, role },
    select: PUBLIC_USER,
  });
}

/** ADMIN changes a role or (de)activates a user. Guards against locking the org out. */
export async function updateUser(admin, userId, { role, isActive }) {
  if (!isAdmin(admin)) throw Errors.forbidden("Only admins can manage users.");
  const target = await prisma.user.findFirst({
    where: { id: userId, organizationId: admin.organizationId },
    select: { id: true, role: true, isActive: true },
  });
  if (!target) throw Errors.notFound("User");

  if (target.id === admin.id && (isActive === false || (role && role !== "ADMIN"))) {
    throw Errors.badRequest("You cannot deactivate or demote your own account.");
  }
  const losesAdmin = target.role === "ADMIN" && ((role && role !== "ADMIN") || isActive === false);
  if (losesAdmin) {
    const otherAdmins = await prisma.user.count({
      where: { organizationId: admin.organizationId, role: "ADMIN", isActive: true, id: { not: target.id } },
    });
    if (otherAdmins === 0) throw Errors.badRequest("The organization must keep at least one active admin.");
  }

  return prisma.user.update({
    where: { id: target.id },
    data: { ...(role ? { role } : {}), ...(isActive !== undefined ? { isActive } : {}) },
    select: PUBLIC_USER,
  });
}

export async function updateProfile(user, { name, email }) {
  if (email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (taken && taken.id !== user.id) throw Errors.conflict("Another account already uses this email.");
  }
  return prisma.user.update({ where: { id: user.id }, data: { name, email }, select: PUBLIC_USER });
}

export async function changePassword(user, { currentPassword, newPassword }) {
  const record = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  const valid = record && (await bcrypt.compare(currentPassword, record.passwordHash));
  if (!valid) {
    throw Errors.badRequest("Your current password is incorrect.", {
      fields: { currentPassword: "Your current password is incorrect." },
    });
  }
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
}

export function getOrganization(user) {
  return prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: { id: true, name: true, createdAt: true },
  });
}

export async function updateOrganization(admin, { name }) {
  if (!isAdmin(admin)) throw Errors.forbidden("Only admins can rename the organization.");
  return prisma.organization.update({
    where: { id: admin.organizationId },
    data: { name },
    select: { id: true, name: true },
  });
}

/** Make sure an assignee belongs to the organization and is active. */
export async function assertAssignableUser(user, assigneeId) {
  if (!assigneeId) return;
  const assignee = await prisma.user.findFirst({
    where: { id: assigneeId, organizationId: user.organizationId, isActive: true },
    select: { id: true },
  });
  if (!assignee) {
    throw Errors.badRequest("Choose an active team member.", {
      fields: { assignedToId: "Choose an active team member." },
    });
  }
}
