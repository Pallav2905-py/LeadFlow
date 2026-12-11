import "server-only";
import { prisma } from "@/lib/prisma";
import { AppError, Errors } from "@/lib/errors";
import { isAdmin } from "@/lib/permissions";
import { resultsFileSchema } from "@/lib/validation/research";

/**
 * The experiment plan of the RA-CMF study. Rows are created with status
 * PLANNED; admins update the status as the research team progresses.
 */
export const DEFAULT_EXPERIMENTS = [
  { key: "text_only_baseline", name: "Text-only baseline", kind: "BASELINE", description: "Multilingual text encoder on transcripts only." },
  { key: "audio_only_baseline", name: "Audio-only baseline", kind: "BASELINE", description: "Speech encoder on audio only, no transcript." },
  { key: "multimodal_fusion_baseline", name: "Conventional multimodal fusion", kind: "BASELINE", description: "Audio + text with fixed (concatenation or attention) fusion, no reliability input." },
  { key: "ra_cmf", name: "Proposed RA-CMF", kind: "PROPOSED", description: "Reliability-aware, context-sensitive adaptive fusion of audio, text and context." },
  { key: "ablation_no_reliability", name: "Ablation: without reliability estimation", kind: "ABLATION", description: "RA-CMF with the reliability signals removed from the gating network." },
  { key: "ablation_no_context", name: "Ablation: without context", kind: "ABLATION", description: "RA-CMF without the conversation-context encoder." },
  { key: "robustness_noise", name: "Robustness: background noise", kind: "ROBUSTNESS", description: "All models evaluated with added noise at several signal-to-noise ratios." },
  { key: "robustness_incomplete_transcript", name: "Robustness: incomplete transcripts", kind: "ROBUSTNESS", description: "Randomly dropped or truncated transcript segments / ASR errors." },
  { key: "robustness_code_switching", name: "Robustness: code-switching", kind: "ROBUSTNESS", description: "Hindi-English and Marathi-English code-switched conversations." },
];

/** Make sure the planned experiments exist for this organization (idempotent). */
export async function ensureDefaultExperiments(organizationId) {
  const existing = await prisma.researchExperiment.findMany({ where: { organizationId }, select: { key: true } });
  const have = new Set(existing.map((e) => e.key));
  const missing = DEFAULT_EXPERIMENTS.map((e, i) => ({ ...e, sortOrder: i, organizationId })).filter((e) => !have.has(e.key));
  if (missing.length) {
    await prisma.researchExperiment.createMany({ data: missing }).catch((error) => {
      // A concurrent request may have created them; the unique index keeps data consistent.
      if (error?.code !== "P2002") throw error;
    });
  }
}

export async function listExperiments(user) {
  await ensureDefaultExperiments(user.organizationId);
  return prisma.researchExperiment.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { sortOrder: "asc" },
  });
}

export async function updateExperiment(user, id, { status }) {
  if (!isAdmin(user)) throw Errors.forbidden("Only admins can change experiment status.");
  const experiment = await prisma.researchExperiment.findFirst({ where: { id, organizationId: user.organizationId }, select: { id: true } });
  if (!experiment) throw Errors.notFound("Experiment");
  return prisma.researchExperiment.update({ where: { id }, data: { status } });
}

/** Uploaded results, newest first, with experiment info. */
export async function listResults(user) {
  const results = await prisma.researchResult.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { createdAt: "desc" },
    include: { experiment: { select: { id: true, key: true, name: true, kind: true } } },
    take: 200,
  });
  const uploaderIds = [...new Set(results.map((r) => r.uploadedById))];
  const users = uploaderIds.length
    ? await prisma.user.findMany({ where: { id: { in: uploaderIds }, organizationId: user.organizationId }, select: { id: true, name: true } })
    : [];
  return results.map((r) => ({ ...r, uploadedByName: users.find((u) => u.id === r.uploadedById)?.name ?? null }));
}

/** Validate and store an uploaded results file (admin only). */
export async function uploadResults(user, json) {
  if (!isAdmin(user)) throw Errors.forbidden("Only admins can upload evaluation results.");
  const file = resultsFileSchema.parse(json);
  const experiments = await listExperiments(user);
  const byKey = new Map(experiments.map((e) => [e.key, e]));
  const unknown = file.results.map((r) => r.experiment_key).filter((key) => !byKey.has(key));
  if (unknown.length) {
    throw new AppError("UNKNOWN_EXPERIMENT", `Unknown experiment_key: ${[...new Set(unknown)].join(", ")}. Use the keys listed in the experiment plan.`, 400, {
      validKeys: experiments.map((e) => e.key),
    });
  }
  await prisma.researchResult.createMany({
    data: file.results.map(({ experiment_key, ...metrics }) => ({
      organizationId: user.organizationId,
      experimentId: byKey.get(experiment_key).id,
      datasetDescription: file.dataset_description,
      isRealOutcomeData: file.is_real_outcome_data,
      metrics,
      notes: file.notes ?? null,
      uploadedById: user.id,
    })),
  });
  return { stored: file.results.length };
}

export async function deleteResult(user, id) {
  if (!isAdmin(user)) throw Errors.forbidden("Only admins can delete results.");
  const result = await prisma.researchResult.findFirst({ where: { id, organizationId: user.organizationId }, select: { id: true } });
  if (!result) throw Errors.notFound("Result");
  await prisma.researchResult.delete({ where: { id } });
}
