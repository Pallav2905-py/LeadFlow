import "server-only";
import { PrismaClient } from "@prisma/client";

/**
 * Prisma client singleton.
 * In development, Next.js hot reload re-imports modules; keeping the client on
 * globalThis stops it from opening a new connection pool on every reload.
 *
 * Which AI vendor produced a record is kept in the database for research
 * traceability, but it is never read back for the UI:
 * - AIAnalysis.modelName is omitted from every query result;
 * - Transcript.source is mapped to AUTOMATIC / MANUAL by publicTranscript().
 * (A client extension is not used: its results are not plain objects, which
 * Server Components cannot pass to Client Components.)
 */
const globalForPrisma = globalThis;

function createClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    omit: { aIAnalysis: { modelName: true } },
  });
}

export const prisma = globalForPrisma.__leadflowPrismaV4 ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__leadflowPrismaV4 = prisma;
}
