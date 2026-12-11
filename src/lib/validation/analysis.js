import { z } from "zod";
import { CUSTOMER_INTENTS, NEXT_ACTIONS, OBJECTION_TYPES, REQUIREMENT_CATEGORIES } from "@/constants";

/**
 * Server-side validation of Gemini's analysis JSON (Gemini's own schema
 * enforcement is not trusted on its own).
 * - Required: customer_intent, summary, lead_readiness, suggested_next_action.
 * - Optional arrays default to [] and unknown enum values fall back safely.
 */

const text = (max) => z.string().trim().max(max);
const quote = z.string().trim().max(1000).catch("").default("");
/** Array where invalid items are dropped individually (one bad item must not discard the rest). */
const lenientArray = (item, maxItems) =>
  z
    .array(z.unknown())
    .catch([])
    .default([])
    .transform((list) =>
      list
        .map((entry) => item.safeParse(entry))
        .filter((result) => result.success)
        .map((result) => result.data)
        .slice(0, maxItems)
    );

const stringList = (maxItems, maxLen = 500) =>
  z
    .array(z.string().trim().max(maxLen))
    .catch([])
    .default([])
    .transform((list) => list.filter(Boolean).slice(0, maxItems));

export const analysisOutputSchema = z.object({
  language: z.string().trim().max(60).catch("").default(""),
  customer_intent: z.string().trim().min(1),
  intent_confidence: z.enum(["high", "medium", "low"]).catch("low").default("low"),
  requirements: lenientArray(
    z.object({
        category: z.enum(REQUIREMENT_CATEGORIES).catch("other"),
        detail: text(500).min(1),
        evidence_quote: quote,
      }),
    25
  ),
  objections: lenientArray(
    z.object({
        type: z.enum(OBJECTION_TYPES).catch("other"),
        detail: text(500).min(1),
        severity: z.enum(["low", "medium", "high"]).catch("medium"),
        resolved_in_call: z.boolean().catch(false).default(false),
        evidence_quote: quote,
      }),
    20
  ),
  engagement_indicators: lenientArray(
    z.object({
        signal: text(300).min(1),
        direction: z.enum(["positive", "negative", "neutral"]).catch("neutral"),
        evidence_quote: quote,
      }),
    20
  ),
  summary: z.string().trim().min(1).max(3000),
  key_points: stringList(10),
  lead_readiness: z.enum(["High", "Medium", "Low", "Insufficient Information"]),
  readiness_score: z.number().nullable().optional().catch(null),
  readiness_explanation: stringList(10),
  suggested_next_action: z.object({
    action: z.enum(NEXT_ACTIONS).catch("Other"),
    detail: z.string().trim().max(1000).catch("").default(""),
    suggested_timing: z.string().trim().max(200).nullable().optional().catch(null),
  }),
  evidence: lenientArray(
    z.object({ quote: z.string().trim().min(1).max(1000), supports: z.string().trim().max(500).catch("").default("") }),
    25
  ),
  uncertainty_notes: stringList(15),
  requires_human_review: z.boolean().catch(true).default(false),
});

/** Normalize an intent string to one of the allowed values. */
export function normalizeIntent(value) {
  const match = CUSTOMER_INTENTS.find((i) => i.toLowerCase() === String(value).trim().toLowerCase());
  return match ?? null;
}

/** Request bodies */
export const analyzeRequestSchema = z.object({ force: z.boolean().optional().default(false) });

export const generateTranscriptSchema = z.object({ replace: z.boolean().optional().default(false) });

export const assistantRequestSchema = z.object({
  leadId: z.string().regex(/^[a-f0-9]{24}$/i, "Choose a lead"),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(8000),
      })
    )
    .min(1, "Type a question")
    .max(40)
    .refine((list) => list.at(-1)?.role === "user", "The last message must be a question."),
});

export const insightsQuerySchema = z.object({
  readiness: z.enum(["HIGH", "MEDIUM", "LOW", "INSUFFICIENT_INFORMATION"]).optional().catch(undefined),
  intent: z.enum(CUSTOMER_INTENTS).optional().catch(undefined),
  review: z.enum(["needs", "reviewed"]).optional().catch(undefined),
  rep: z.string().regex(/^[a-f0-9]{24}$/i).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
});
