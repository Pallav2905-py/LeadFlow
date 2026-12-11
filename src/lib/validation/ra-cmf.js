import { z } from "zod";
import { CUSTOMER_INTENTS, OBJECTION_TYPES } from "@/constants";

/**
 * Response of POST {RA_CMF_INFERENCE_URL}/predict (docs/RA-CMF-INTEGRATION.md).
 * Validated before anything is stored, so a faulty service cannot write junk.
 */
const prob = z.number().min(0).max(1);
const READINESS_LABELS = ["High", "Medium", "Low", "Insufficient Information"];

export const raCmfPredictionSchema = z.object({
  model_version: z.string().trim().min(1).max(80),
  predictions: z.object({
    intent: z.object({ label: z.enum(CUSTOMER_INTENTS), probabilities: z.record(z.string(), prob) }),
    objections: z.array(z.object({ type: z.enum(OBJECTION_TYPES), probability: prob })).max(20),
    engagement_cues: z.array(z.object({ cue: z.string().trim().max(60), probability: prob })).max(20),
    readiness: z.object({
      label: z.enum(READINESS_LABELS),
      score: prob,
      probabilities: z.record(z.string(), prob).optional(),
    }),
  }),
  reliability: z.object({ audio: prob.nullable(), text: prob, context: prob, language_id: prob.nullable().optional() }),
  fusion_weights: z.object({ audio: prob, text: prob, context: prob }),
  uncertainty: z.object({ score: prob, requires_review: z.boolean(), method: z.string().max(120).optional() }),
  signals: z
    .object({
      language: z.object({ code: z.string().max(20), confidence: prob }).nullable().optional(),
      audio: z.record(z.string(), z.number()).nullable().optional(),
      transcript: z.record(z.string(), z.number()).nullable().optional(),
    })
    .nullable()
    .optional(),
  warnings: z.array(z.string().max(300)).max(10).optional(),
  notice: z.string().max(300).nullable().optional(),
  latency_ms: z.number().min(0).optional(),
});

export const READINESS_LABEL_TO_ENUM = {
  High: "HIGH",
  Medium: "MEDIUM",
  Low: "LOW",
  "Insufficient Information": "INSUFFICIENT_INFORMATION",
};
