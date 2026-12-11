/**
 * Prisma's `contains` filter becomes a MongoDB $regex WITHOUT escaping, so
 * "A.B" would also match "AXB". Escape user text before searching.
 */
export function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
