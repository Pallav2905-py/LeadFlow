import "server-only";
import { getCurrentUser } from "@/lib/session";
import { Errors } from "@/lib/errors";

/**
 * Access rules
 * - ADMIN: everything inside their own organization.
 * - SALES_REP: leads assigned to them plus unassigned leads, and the calls,
 *   analyses and follow-ups linked to those leads.
 * - Nobody can ever read another organization's data: every helper below
 *   includes organizationId.
 */

export const isAdmin = (user) => user?.role === "ADMIN";

/** Get the signed-in user or throw 401. Use at the top of every API route. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw Errors.unauthorized();
  return user;
}

/** Get the signed-in ADMIN or throw 401/403. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdmin(user)) throw Errors.forbidden("Only admins can do this.");
  return user;
}

/** Filter for leads a SALES_REP may see (assigned to them or unassigned). */
function repLeadFilter(user) {
  return {
    OR: [
      { assignedToId: user.id },
      { assignedToId: null },
      // MongoDB documents written without the field are "unset", not null.
      { assignedToId: { isSet: false } },
    ],
  };
}

/** Prisma `where` for Lead queries. */
export function leadScope(user) {
  if (isAdmin(user)) return { organizationId: user.organizationId };
  return { organizationId: user.organizationId, ...repLeadFilter(user) };
}

/** Prisma `where` for models that have a `lead` relation (Call, FollowUp, AIAnalysis, Activity). */
export function leadRelationScope(user) {
  if (isAdmin(user)) return { organizationId: user.organizationId };
  return { organizationId: user.organizationId, lead: { is: repLeadFilter(user) } };
}

/** Check a loaded lead (needs organizationId and assignedToId). */
export function canAccessLead(user, lead) {
  if (!lead || lead.organizationId !== user.organizationId) return false;
  if (isAdmin(user)) return true;
  return !lead.assignedToId || lead.assignedToId === user.id;
}

/** Throw 404 (not 403, to avoid revealing existence) when access is not allowed. */
export function assertLeadAccess(user, lead, what = "Lead") {
  if (!canAccessLead(user, lead)) throw Errors.notFound(what);
}

/** True for a well-formed MongoDB ObjectId string. */
export function isObjectId(value) {
  return typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
}

/** Throw 404 for malformed IDs before they reach Prisma. */
export function assertObjectId(value, what = "Record") {
  if (!isObjectId(value)) throw Errors.notFound(what);
}
