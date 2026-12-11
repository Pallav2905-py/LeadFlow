import { z } from "zod";
import {
  dateTime,
  enumOf,
  looseBoolean,
  objectId,
  optionalText,
} from "@/lib/validation/common";
import { CALL_DIRECTIONS, CALL_LANGUAGES, CALL_OUTCOMES, ANALYSIS_STATUSES } from "@/constants";

const MAX_DURATION_SECONDS = 6 * 60 * 60;

/** Parse "mm:ss", "h:mm:ss" or plain seconds. Returns null for empty, NaN for invalid. */
export function parseDuration(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : NaN;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const parts = text.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return NaN;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n > 59)) return NaN;
  return nums.length === 2 ? nums[0] * 60 + nums[1] : nums[0] * 3600 + nums[1] * 60 + nums[2];
}

/** Duration field that accepts mm:ss text and outputs seconds (or null). */
export const durationField = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => parseDuration(v))
  .refine((v) => v === null || (Number.isFinite(v) && v <= MAX_DURATION_SECONDS), {
    message: "Use mm:ss, e.g. 04:35",
  });

/** Participants: comma/newline separated text or an array of names. */
const participantsField = z
  .union([z.string(), z.array(z.string()), z.null(), z.undefined()])
  .transform((v) => {
    const list = Array.isArray(v) ? v : String(v ?? "").split(/[,\n]/);
    return list.map((s) => s.trim()).filter(Boolean);
  })
  .refine((list) => list.length <= 10, "Add at most 10 participants")
  .refine((list) => list.every((s) => s.length <= 80), "Participant names are limited to 80 characters");

export const callSchema = z.object({
  leadId: objectId.or(z.literal("")).refine((v) => v !== "", "Choose a lead"),
  callDate: dateTime("Call date"),
  duration: durationField,
  direction: enumOf(CALL_DIRECTIONS),
  language: enumOf(CALL_LANGUAGES),
  outcome: enumOf(CALL_OUTCOMES, "Choose an outcome"),
  notes: optionalText(4000),
  participants: participantsField,
  consentObtained: looseBoolean,
  consentNote: optionalText(500),
});

/** Editing a call does not move it to another lead. */
export const callUpdateSchema = callSchema.omit({ leadId: true });

export const callQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  outcome: enumOf(CALL_OUTCOMES).optional().catch(undefined),
  language: enumOf(CALL_LANGUAGES).optional().catch(undefined),
  analysis: enumOf(ANALYSIS_STATUSES).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  leadId: objectId.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20).catch(20),
});

export const transcriptSchema = z.object({
  text: z
    .string({ error: "Transcript text is required" })
    .trim()
    .min(1, "Transcript text is required")
    .max(200_000, "Transcripts are limited to 200,000 characters"),
  language: optionalText(60),
});
