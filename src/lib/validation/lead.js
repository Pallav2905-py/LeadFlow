import { z } from "zod";
import {
  enumOf,
  objectId,
  optionalEmail,
  optionalObjectId,
  optionalPhone,
  optionalText,
  requiredText,
} from "@/lib/validation/common";
import { LEAD_SOURCES, LEAD_STATUSES, READINESS, PAGE_SIZE_OPTIONS } from "@/constants";

export const leadSchema = z
  .object({
    name: requiredText("Full name", 120, 2),
    email: optionalEmail,
    phone: optionalPhone,
    company: optionalText(120),
    productInterest: optionalText(200),
    source: enumOf(LEAD_SOURCES, "Choose a lead source"),
    location: optionalText(120),
    notes: optionalText(4000),
    assignedToId: optionalObjectId,
    status: enumOf(LEAD_STATUSES, "Choose a status"),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: "Enter a phone number or an email address",
    path: ["phone"],
  });

export const leadStatusSchema = z.object({
  status: enumOf(LEAD_STATUSES, "Choose a status"),
});

export const noteSchema = z.object({
  text: z.string().trim().min(1, "Write a note first").max(4000, "Notes are limited to 4,000 characters"),
});

export const bulkLeadSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), ids: z.array(objectId).min(1).max(500), assignedToId: optionalObjectId }),
  z.object({ action: z.literal("status"), ids: z.array(objectId).min(1).max(500), status: enumOf(LEAD_STATUSES) }),
  z.object({ action: z.literal("delete"), ids: z.array(objectId).min(1).max(500) }),
]);

/** URL search params of the leads list page. Invalid values fall back to defaults. */
export const leadQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: enumOf(LEAD_STATUSES).optional().catch(undefined),
  source: enumOf(LEAD_SOURCES).optional().catch(undefined),
  readiness: z.enum([...Object.keys(READINESS), "NONE"]).optional().catch(undefined),
  assignedTo: z
    .union([objectId, z.literal("unassigned"), z.literal("me")])
    .optional()
    .catch(undefined),
  sort: z.enum(["createdAt", "lastContactedAt", "name", "readiness"]).default("createdAt").catch("createdAt"),
  dir: z.enum(["asc", "desc"]).default("desc").catch("desc"),
  page: z.coerce.number().int().min(1).max(10000).default(1).catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((n) => PAGE_SIZE_OPTIONS.includes(n))
    .default(20)
    .catch(20),
});

/** Lead import wizard bodies (rows come back from the parse step). */
const importRows = z
  .array(z.record(z.string().max(200), z.union([z.string().max(5000), z.number(), z.boolean(), z.null()]).transform((v) => (v === null ? "" : String(v)))))
  .min(1, "There are no rows to import")
  .max(2000, "Import up to 2,000 rows at a time");

export const importPreviewSchema = z.object({
  mapping: z.record(z.string().max(40), z.string().max(200)),
  rows: importRows,
});

export const importCommitSchema = importPreviewSchema.extend({
  duplicates: z.enum(["skip", "import"]).default("skip"),
  assignedToId: optionalObjectId,
  fileName: z.string().trim().max(120).optional(),
});

/** Analytics filters (URL search params). */
export const analyticsQuerySchema = z.object({
  range: z.enum(["7d", "30d", "90d", "12m", "custom"]).default("30d").catch("30d"),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  rep: objectId.optional().catch(undefined),
});
