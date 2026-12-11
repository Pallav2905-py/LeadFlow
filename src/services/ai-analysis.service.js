import "server-only";
import crypto from "node:crypto";
import { startOfMonth } from "date-fns";

import { prisma } from "@/lib/prisma";
import { AppError, Errors } from "@/lib/errors";
import { isAdmin, leadRelationScope, leadScope } from "@/lib/permissions";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { env } from "@/lib/env";
import { generateJson, isAiConfigured, notConfiguredError } from "@/lib/llm";
import { getGeminiModel } from "@/lib/gemini";
import {
  ANALYSIS_PROMPT_VERSION,
  ANALYSIS_REPAIR_INSTRUCTION,
  ANALYSIS_RESPONSE_SCHEMA,
  ANALYSIS_SYSTEM_INSTRUCTION,
  TRANSCRIPT_CHAR_BUDGET,
  buildAnalysisPrompt,
} from "@/lib/ai/prompts/analysis";
import { analysisOutputSchema, normalizeIntent } from "@/lib/validation/analysis";
import { verifyEvidence } from "@/lib/ai/evidence";
import { CALL_LANGUAGES, READINESS, READINESS_FROM_TEXT, LEAD_SOURCES, LEAD_STATUSES, formatCallId, labelOf } from "@/constants";
import { logActivity } from "@/services/activity.service";
import { loadCallForUser } from "@/services/call.service";

/* ─────────────────────────────── helpers ─────────────────────────────── */

export function hashTranscript(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

/** Very short or one-sided transcripts always need a human look. */
function transcriptQualityNotes(text) {
  const notes = [];
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words < 40) notes.push(`The transcript is very short (${words} words), so conclusions are tentative.`);
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const speakers = new Set(lines.map((l) => l.match(/^([^:]{1,30}):/)?.[1]?.toLowerCase()).filter(Boolean));
  if (lines.length >= 4 && speakers.size === 1) notes.push("Only one speaker label appears; the conversation may be one-sided.");
  return { notes, forceReview: words < 40 };
}

/**
 * Validate and post-process the model output. Pure function (easy to test).
 * Throws AppError ANALYSIS_INVALID when required fields are missing.
 */
export function postProcessAnalysis(raw, transcript, { truncated = false } = {}) {
  const parsed = analysisOutputSchema.safeParse(raw);
  if (!parsed.success) {
    const missing = [...new Set(parsed.error.issues.map((i) => i.path[0]))].join(", ");
    throw new AppError("ANALYSIS_INVALID", `The AI response was missing or had invalid fields (${missing}).`, 502);
  }
  const data = parsed.data;
  const notes = [...data.uncertainty_notes];

  // Intent must be one of the allowed values.
  let intent = normalizeIntent(data.customer_intent);
  if (!intent) {
    notes.push(`The model returned an unrecognised intent ("${data.customer_intent.slice(0, 60)}"); shown as Unclear.`);
    intent = "Unclear";
  }

  // Score: clamp to 0–100; null for "Insufficient Information".
  const readiness = READINESS_FROM_TEXT[data.lead_readiness];
  let score = typeof data.readiness_score === "number" && Number.isFinite(data.readiness_score) ? Math.round(data.readiness_score) : null;
  if (score !== null) score = Math.min(100, Math.max(0, score));
  if (readiness === "INSUFFICIENT_INFORMATION") score = null;

  // Evidence must exist in the transcript.
  const { result, checked, unverified } = verifyEvidence(data, transcript);
  if (unverified > 0) {
    notes.push(
      `${unverified} of ${checked} evidence quote(s) could not be found in the transcript and are marked unverified.`
    );
  }
  if (truncated) {
    notes.push(`The transcript was longer than ${TRANSCRIPT_CHAR_BUDGET.toLocaleString("en-IN")} characters; only the first part was analyzed.`);
  }

  const quality = transcriptQualityNotes(transcript);
  notes.push(...quality.notes);
  const requiresHumanReview =
    data.requires_human_review || quality.forceReview || (checked > 0 && unverified / checked > 0.5);

  return {
    language: data.language || null,
    customerIntent: intent,
    intentConfidence: data.intent_confidence,
    requirements: result.requirements,
    objections: result.objections,
    engagementIndicators: result.engagement_indicators,
    summary: data.summary,
    keyPoints: data.key_points,
    leadReadiness: readiness,
    readinessScore: score,
    readinessExplanation: data.readiness_explanation,
    suggestedNextAction: {
      action: data.suggested_next_action.action,
      detail: data.suggested_next_action.detail,
      suggested_timing: data.suggested_next_action.suggested_timing ?? null,
    },
    evidence: result.evidence,
    uncertaintyNotes: [...new Set(notes)],
    requiresHumanReview,
  };
}

/** Call the AI once, and retry once with a repair instruction if the output is invalid. */
async function runModel(prompt, transcript, truncated) {
  const request = (contents) =>
    generateJson({
      systemInstruction: ANALYSIS_SYSTEM_INSTRUCTION,
      contents,
      responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      temperature: env.GEMINI_TEMPERATURE,
      timeoutMs: 90_000,
    });

  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const contents =
      attempt === 0
        ? prompt
        : [
            { role: "user", parts: [{ text: prompt }] },
            { role: "user", parts: [{ text: ANALYSIS_REPAIR_INSTRUCTION }] },
          ];
    try {
      const { data, model } = await request(contents);
      return { processed: postProcessAnalysis(data, transcript, { truncated }), model };
    } catch (error) {
      const repairable = error instanceof AppError && ["AI_INVALID_JSON", "ANALYSIS_INVALID"].includes(error.code);
      if (!repairable) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/* ─────────────────────────────── analyze ─────────────────────────────── */

/**
 * Analyze a call's transcript with LeadFlow AI (only when the user clicks a button).
 * Returns the stored analysis; re-uses the latest one when the transcript hash
 * is unchanged unless `force` is true (Re-analyze).
 */
export async function analyzeCall(user, callId, { force = false } = {}) {
  const call = await loadCallForUser(user, callId, {
    transcript: true,
    lead: { select: { id: true, name: true, company: true, productInterest: true, status: true, source: true } },
  });
  // The transcript always comes from the database, never from the client.
  if (!call.transcript?.text?.trim()) {
    throw new AppError("NO_TRANSCRIPT", "This call has no transcript yet. Upload the call recording; it is transcribed automatically.", 400);
  }
  const transcriptText = call.transcript.text;
  const transcriptHash = hashTranscript(transcriptText);

  if (!force) {
    const existing = await prisma.aIAnalysis.findFirst({
      where: { callId, organizationId: user.organizationId, status: "COMPLETED", transcriptHash },
      orderBy: { createdAt: "desc" },
    });
    if (existing) return { analysis: existing, cached: true };
  }

  if (!isAiConfigured()) throw notConfiguredError();
  enforceRateLimit(`ai:${user.id}`, LIMITS.ai.limit, LIMITS.ai.windowMs, "You are sending AI requests too quickly. Please wait a minute.");

  const previous = await prisma.aIAnalysis.findFirst({
    where: { leadId: call.leadId, organizationId: user.organizationId, status: "COMPLETED" },
    orderBy: { createdAt: "desc" },
    select: { summary: true, callId: true },
  });

  const truncated = transcriptText.length > TRANSCRIPT_CHAR_BUDGET;
  const prompt = buildAnalysisPrompt({
    transcript: truncated ? transcriptText.slice(0, TRANSCRIPT_CHAR_BUDGET) : transcriptText,
    truncated,
    callLanguage: labelOf(CALL_LANGUAGES, call.language),
    detectedLanguage: call.transcript.language,
    lead: {
      ...call.lead,
      status: labelOf(LEAD_STATUSES, call.lead.status),
      source: labelOf(LEAD_SOURCES, call.lead.source),
    },
    previousSummary: previous?.summary ?? null,
    callNotes: call.notes,
  });

  const previousStatus = call.analysisStatus;
  await prisma.call.update({ where: { id: callId }, data: { analysisStatus: "ANALYZING" } });

  let outcome;
  try {
    outcome = await runModel(prompt, transcriptText, truncated);
  } catch (error) {
    const invalid = error instanceof AppError && ["AI_INVALID_JSON", "ANALYSIS_INVALID", "AI_EMPTY", "AI_BLOCKED"].includes(error.code);
    if (invalid) {
      // Keep a FAILED record so the history shows what happened.
      await prisma.aIAnalysis.create({
        data: {
          callId,
          leadId: call.leadId,
          organizationId: user.organizationId,
          modelName: getGeminiModel(),
          promptVersion: ANALYSIS_PROMPT_VERSION,
          transcriptHash,
          status: "FAILED",
          errorMessage: error.message,
          createdById: user.id,
          keyPoints: [],
          readinessExplanation: [],
          uncertaintyNotes: [],
        },
      });
      await prisma.call.update({ where: { id: callId }, data: { analysisStatus: "FAILED" } });
    } else {
      // Transient problems (rate limit, timeout, network): restore the previous state.
      await prisma.call.update({
        where: { id: callId },
        data: { analysisStatus: previousStatus === "ANALYZING" ? "NOT_ANALYZED" : previousStatus },
      });
    }
    throw error;
  }

  const { processed, model } = outcome;
  const analysis = await prisma.$transaction(async (tx) => {
    const created = await tx.aIAnalysis.create({
      data: {
        callId,
        leadId: call.leadId,
        organizationId: user.organizationId,
        modelName: model,
        promptVersion: ANALYSIS_PROMPT_VERSION,
        transcriptHash,
        status: "COMPLETED",
        createdById: user.id,
        reviewedById: null,
        reviewedAt: null,
        ...processed,
      },
    });
    await tx.leadScore.create({
      data: {
        leadId: call.leadId,
        organizationId: user.organizationId,
        source: "GEMINI_HEURISTIC",
        readiness: processed.leadReadiness,
        score: processed.readinessScore,
        explanation: processed.readinessExplanation,
        modelVersion: `${model} / prompt ${ANALYSIS_PROMPT_VERSION}`,
        analysisId: created.id,
      },
    });
    await tx.lead.update({
      where: { id: call.leadId },
      data: {
        latestReadiness: processed.leadReadiness,
        latestReadinessScore: processed.readinessScore,
        latestAnalysisAt: created.createdAt,
      },
    });
    await tx.call.update({
      where: { id: callId },
      data: { analysisStatus: processed.requiresHumanReview ? "NEEDS_REVIEW" : "COMPLETED", analysisOutdated: false },
    });
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: call.leadId,
        userId: user.id,
        type: "AI_ANALYSIS",
        description: `${formatCallId(call.callNumber)} analyzed · ${processed.customerIntent} · readiness ${labelOf(READINESS, processed.leadReadiness)}`,
        metadata: { callId, analysisId: created.id },
      },
      tx
    );
    return created;
  });
  return { analysis, cached: false };
}

/* ─────────────────────────────── reads ─────────────────────────────── */

/** Latest completed analysis of a lead (lead page). */
export function getLatestLeadAnalysis(user, leadId) {
  return prisma.aIAnalysis.findFirst({
    where: { leadId, status: "COMPLETED", ...leadRelationScope(user) },
    orderBy: { createdAt: "desc" },
  });
}

/** All analyses of a call (newest first) for the history dropdown. */
export async function listCallAnalyses(user, callId) {
  await loadCallForUser(user, callId);
  return prisma.aIAnalysis.findMany({
    where: { callId, organizationId: user.organizationId },
    orderBy: { createdAt: "desc" },
    include: { reviewedBy: { select: { id: true, name: true } } },
    take: 20,
  });
}

/** Mark an analysis as reviewed by a human. */
export async function markAnalysisReviewed(user, analysisId) {
  const analysis = await prisma.aIAnalysis.findFirst({
    where: { id: analysisId, ...leadRelationScope(user) },
    select: { id: true, callId: true, status: true },
  });
  if (!analysis) throw Errors.notFound("Analysis");
  if (analysis.status !== "COMPLETED") throw Errors.badRequest("Only completed analyses can be reviewed.");

  const updated = await prisma.aIAnalysis.update({
    where: { id: analysisId },
    data: { reviewedById: user.id, reviewedAt: new Date() },
    include: { reviewedBy: { select: { id: true, name: true } } },
  });
  const latest = await prisma.aIAnalysis.findFirst({
    where: { callId: analysis.callId, status: "COMPLETED" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (latest?.id === analysisId) {
    await prisma.call.updateMany({
      where: { id: analysis.callId, analysisStatus: "NEEDS_REVIEW" },
      data: { analysisStatus: "COMPLETED" },
    });
  }
  return updated;
}

/* ─────────────────────────────── AI Insights page ─────────────────────────────── */

/**
 * Latest completed analysis per call, filtered, plus KPI numbers and the
 * deterministic "leads to prioritize" list (no AI call).
 */
export async function getInsightsOverview(user, filters) {
  const and = [leadRelationScope(user), { status: "COMPLETED" }];
  if (filters.readiness) and.push({ leadReadiness: filters.readiness });
  if (filters.intent) and.push({ customerIntent: filters.intent });
  if (filters.review === "needs") and.push({ requiresHumanReview: true, OR: [{ reviewedAt: null }, { reviewedAt: { isSet: false } }] });
  if (filters.review === "reviewed") and.push({ reviewedAt: { not: null } });
  if (filters.rep && isAdmin(user)) and.push({ call: { is: { createdById: filters.rep } } });
  if (filters.from) and.push({ createdAt: { gte: new Date(`${filters.from}T00:00:00`) } });
  if (filters.to) and.push({ createdAt: { lte: new Date(`${filters.to}T23:59:59.999`) } });

  const rows = await prisma.aIAnalysis.findMany({
    where: { AND: and },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: {
      id: true,
      callId: true,
      leadId: true,
      createdAt: true,
      customerIntent: true,
      intentConfidence: true,
      leadReadiness: true,
      readinessScore: true,
      objections: true,
      requiresHumanReview: true,
      reviewedAt: true,
      lead: { select: { id: true, name: true, company: true } },
      call: { select: { id: true, callNumber: true, callDate: true, createdBy: { select: { name: true } } } },
    },
  });

  // Latest analysis per call only.
  const seen = new Set();
  const latest = rows.filter((r) => (seen.has(r.callId) ? false : seen.add(r.callId)));

  const monthStart = startOfMonth(new Date());
  const [thisMonth, allLatestForKpi] = await Promise.all([
    prisma.aIAnalysis.count({ where: { ...leadRelationScope(user), status: "COMPLETED", createdAt: { gte: monthStart } } }),
    Promise.resolve(latest),
  ]);
  const needsReview = allLatestForKpi.filter((a) => a.requiresHumanReview && !a.reviewedAt).length;
  const scores = allLatestForKpi.map((a) => a.readinessScore).filter((s) => typeof s === "number");
  const objectionCounts = {};
  for (const a of allLatestForKpi) {
    for (const o of Array.isArray(a.objections) ? a.objections : []) {
      objectionCounts[o.type] = (objectionCounts[o.type] ?? 0) + 1;
    }
  }
  const topObjection = Object.entries(objectionCounts).sort((a, b) => b[1] - a[1])[0] ?? null;

  return {
    rows: latest.map((a) => {
      const objections = Array.isArray(a.objections) ? a.objections : [];
      const top = objections.find((o) => !o.resolved_in_call) ?? objections[0] ?? null;
      return {
        id: a.id,
        callId: a.callId,
        lead: a.lead,
        callNumber: a.call.callNumber,
        callDate: a.call.callDate,
        rep: a.call.createdBy?.name ?? null,
        intent: a.customerIntent,
        intentConfidence: a.intentConfidence,
        readiness: a.leadReadiness,
        score: a.readinessScore,
        topObjection: top ? { type: top.type, detail: top.detail, resolved: top.resolved_in_call } : null,
        needsReview: a.requiresHumanReview && !a.reviewedAt,
        createdAt: a.createdAt,
      };
    }),
    kpis: {
      thisMonth,
      total: latest.length,
      needsReviewPct: latest.length ? Math.round((needsReview / latest.length) * 100) : null,
      averageScore: scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null,
      topObjection: topObjection ? { type: topObjection[0], count: topObjection[1] } : null,
    },
  };
}

/** High-readiness leads with no upcoming follow-up (deterministic query). */
export async function getLeadsToPrioritize(user, take = 8) {
  const leads = await prisma.lead.findMany({
    where: { ...leadScope(user), latestReadiness: "HIGH", status: { notIn: ["CONVERTED", "LOST"] } },
    orderBy: [{ latestReadinessScore: "desc" }, { latestAnalysisAt: "desc" }],
    take: 100,
    select: {
      id: true,
      name: true,
      company: true,
      status: true,
      latestReadinessScore: true,
      latestAnalysisAt: true,
      assignedTo: { select: { name: true } },
    },
  });
  if (!leads.length) return [];
  const withUpcoming = await prisma.followUp.findMany({
    where: { organizationId: user.organizationId, leadId: { in: leads.map((l) => l.id) }, status: "PENDING", dueAt: { gte: new Date() } },
    select: { leadId: true },
  });
  const covered = new Set(withUpcoming.map((f) => f.leadId));
  return leads.filter((l) => !covered.has(l.id)).slice(0, take);
}
