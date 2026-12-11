import { z } from "zod";
import { EXPERIMENT_STATUSES } from "@/constants";

/**
 * Schema of an evaluation results file (see docs/research-results-template.json).
 * Every metric is optional (null = not measured), but each result must contain
 * at least one real number. Values are never invented by the app.
 */
const unit = z.number().min(0).max(1).nullable().optional();
const positive = z.number().min(0).nullable().optional();
const languageKey = z.string().trim().min(2).max(20).regex(/^[a-z]{2,3}(-[a-z]+)?$/i, "Use language codes like en, hi, mr or hi-en");

const classification = z
  .object({
    task: z.string().trim().max(60).nullable().optional(),
    labels: z.array(z.string().trim().max(60)).max(30).nullable().optional(),
    macro_f1: unit,
    precision: unit,
    recall: unit,
    confusion_matrix: z.array(z.array(z.number().int().min(0))).max(30).nullable().optional(),
    per_language: z.record(languageKey, z.object({ macro_f1: unit, precision: unit, recall: unit, support: z.number().int().min(0).nullable().optional() })).nullable().optional(),
  })
  .refine((c) => !c.confusion_matrix || !c.labels || (c.confusion_matrix.length === c.labels.length && c.confusion_matrix.every((row) => row.length === c.labels.length)), {
    message: "confusion_matrix must be a square matrix with one row and column per label",
    path: ["confusion_matrix"],
  });

export const resultEntrySchema = z.object({
  experiment_key: z.string().trim().min(1).max(60),
  model_version: z.string().trim().max(80).nullable().optional(),
  classification: classification.nullable().optional(),
  asr: z.object({ per_language: z.record(languageKey, z.object({ wer: positive, cer: positive })) }).nullable().optional(),
  calibration: z.object({ ece: unit, brier: unit }).nullable().optional(),
  uncertainty: z
    .object({ risk_coverage: z.array(z.object({ coverage: z.number().min(0).max(1), risk: z.number().min(0).max(1) })).max(200) })
    .nullable()
    .optional(),
  efficiency: z.object({ latency_ms: positive, memory_mb: positive, hardware: z.string().trim().max(120).nullable().optional() }).nullable().optional(),
  outcome_prediction: z.object({ roc_auc: unit, pr_auc: unit }).nullable().optional(),
});

/** True when an entry contains at least one measured number. */
export function hasAnyMetric(entry) {
  const walk = (value) => {
    if (typeof value === "number") return true;
    if (Array.isArray(value)) return value.some(walk);
    if (value && typeof value === "object") return Object.values(value).some(walk);
    return false;
  };
  const { experiment_key: _key, model_version: _version, ...metrics } = entry;
  return walk(metrics);
}

export const resultsFileSchema = z
  .object({
    schema_version: z.literal("1.0", { error: 'schema_version must be "1.0"' }),
    dataset_description: z.string().trim().min(10, "Describe the dataset (at least 10 characters)").max(2000),
    is_real_outcome_data: z.boolean(),
    notes: z.string().trim().max(4000).nullable().optional(),
    results: z.array(resultEntrySchema).min(1, "Add at least one result").max(30),
  })
  .superRefine((file, ctx) => {
    file.results.forEach((entry, i) => {
      if (!hasAnyMetric(entry)) {
        ctx.addIssue({ code: "custom", path: ["results", i], message: `Result "${entry.experiment_key}" contains no metric values (all null).` });
      }
      if (!file.is_real_outcome_data && entry.outcome_prediction && hasAnyMetric({ experiment_key: "", ...entry.outcome_prediction })) {
        ctx.addIssue({
          code: "custom",
          path: ["results", i, "outcome_prediction"],
          message: "ROC-AUC / PR-AUC are only accepted when is_real_outcome_data is true (genuine outcome-labelled data).",
        });
      }
    });
  });

export const experimentUpdateSchema = z.object({
  status: z.enum(Object.keys(EXPERIMENT_STATUSES)),
});
