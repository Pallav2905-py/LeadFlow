import "server-only";
import { env, isRaCmfConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getFilePath } from "@/lib/storage";
import { raCmfPredictionSchema, READINESS_LABEL_TO_ENUM } from "@/lib/validation/ra-cmf";
import { loadCallForUser } from "@/services/call.service";

/**
 * Client for the RA-CMF inference service.
 *
 * The model is a separate Python/PyTorch service (ra-cmf/ in this repository)
 * reached over HTTP at RA_CMF_INFERENCE_URL. Nothing here runs a model; it only
 * calls that endpoint. Contract: docs/RA-CMF-INTEGRATION.md.
 *
 * Predictions are stored as LeadScore { source: "RA_CMF" } and shown next to –
 * never mixed with – the LeadFlow AI analysis. They never change lead status.
 */

export function isConfigured() {
  return isRaCmfConfigured();
}

function endpoint(pathname) {
  return new URL(pathname, env.RA_CMF_INFERENCE_URL.endsWith("/") ? env.RA_CMF_INFERENCE_URL : `${env.RA_CMF_INFERENCE_URL}/`).toString();
}

async function request(pathname, { method = "GET", body, timeoutMs = 5000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint(pathname), {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const code = typeof data?.error?.code === "string" ? data.error.code.slice(0, 40) : null;
      if (response.status === 422 && code === "NO_INPUT") {
        throw new AppError("RA_CMF_NO_INPUT", "RA-CMF needs a transcript or a readable recording for this call.", 422);
      }
      console.warn("[ra-cmf] service error", { status: response.status, code });
      throw new AppError("RA_CMF_ERROR", `The RA-CMF service responded with HTTP ${response.status}.`, 502);
    }
    return data;
  } catch (error) {
    if (error instanceof AppError) throw error;
    const timeout = controller.signal.aborted;
    throw new AppError(timeout ? "RA_CMF_TIMEOUT" : "RA_CMF_UNREACHABLE", timeout ? "The RA-CMF service did not respond in time." : "The RA-CMF service could not be reached.", 503);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET {RA_CMF_INFERENCE_URL}/health
 * @returns {{ configured: boolean, connected: boolean, modelVersion: string|null, error: string|null }}
 */
export async function healthCheck() {
  if (!isConfigured()) return { configured: false, connected: false, modelVersion: null, error: null };
  try {
    const data = await request("health", { timeoutMs: 3000 });
    const ok = data?.status === "ok";
    return {
      configured: true,
      connected: ok,
      modelVersion: typeof data?.model_version === "string" ? data.model_version.slice(0, 80) : null,
      error: ok ? null : "The service did not report status \"ok\".",
    };
  } catch (error) {
    return { configured: true, connected: false, modelVersion: null, error: error.message };
  }
}

/** POST {RA_CMF_INFERENCE_URL}/predict */
export async function predict({ callId, audioPath, transcript, context }) {
  if (!isConfigured()) {
    throw new AppError("RA_CMF_NOT_CONFIGURED", "RA-CMF is not connected. Set RA_CMF_INFERENCE_URL when the model service exists.", 503);
  }
  return request("predict", {
    method: "POST",
    timeoutMs: 60_000,
    body: {
      request_id: `${callId}-${Date.now()}`,
      call_id: callId,
      audio: audioPath ? { path: audioPath } : null,
      transcript: transcript ?? null,
      context: context ?? null,
    },
  });
}

/** Shape stored in LeadScore.explanation and returned to the UI (no transcript or audio content). */
function toPublic(score) {
  const e = score.explanation ?? {};
  return {
    id: score.id,
    createdAt: score.createdAt,
    modelVersion: score.modelVersion,
    readiness: score.readiness,
    score: score.score,
    predictions: e.predictions ?? null,
    reliability: e.reliability ?? null,
    fusionWeights: e.fusion_weights ?? null,
    uncertainty: e.uncertainty ?? null,
    signals: e.signals ?? null,
    warnings: e.warnings ?? [],
    notice: e.notice ?? null,
    latencyMs: e.latency_ms ?? null,
  };
}

/** RA-CMF predictions of one call, newest first. */
export async function listCallPredictions(user, callId) {
  const call = await loadCallForUser(user, callId);
  const scores = await prisma.leadScore.findMany({
    where: { leadId: call.leadId, organizationId: user.organizationId, source: "RA_CMF" },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return scores.filter((s) => s.explanation?.callId === callId).slice(0, 10).map(toPublic);
}

/**
 * Run RA-CMF on a call (user-triggered). Sends the recording path, transcript
 * and call context to the inference service, validates the answer and stores
 * it as a separate LeadScore. Lead status and the lead's latest readiness are
 * not changed.
 */
export async function runPrediction(user, callId) {
  if (!isConfigured()) {
    throw new AppError("RA_CMF_NOT_CONFIGURED", "RA-CMF is not connected. Set RA_CMF_INFERENCE_URL and start the model service.", 503);
  }
  enforceRateLimit(`ra-cmf:${user.id}`, 12, 60_000, "Too many RA-CMF requests. Please wait a minute.");
  const call = await loadCallForUser(user, callId, {
    transcript: { select: { text: true, language: true, source: true, confidence: true } },
    lead: { select: { status: true } },
  });
  if (!call.transcript?.text?.trim() && !call.recording?.storageKey) {
    throw new AppError("RA_CMF_NO_INPUT", "Upload a recording first – RA-CMF needs the recording or its transcript.", 400);
  }
  const previousCalls = await prisma.call.count({
    where: { leadId: call.leadId, organizationId: user.organizationId, callDate: { lt: call.callDate } },
  });

  const raw = await predict({
    callId,
    audioPath: call.recording?.storageKey ? getFilePath(call.recording.storageKey) : null,
    transcript: call.transcript
      ? {
          text: call.transcript.text,
          language: call.transcript.language ?? null,
          source: call.transcript.source === "MANUAL" ? "MANUAL" : "AUTOMATIC",
          asr_confidence: typeof call.transcript.confidence === "number" ? call.transcript.confidence : null,
        }
      : null,
    context: {
      lead_status: call.lead?.status ?? null,
      previous_calls: previousCalls,
      call_duration_seconds: call.durationSeconds ?? call.recording?.durationSeconds ?? null,
      call_language: call.language ?? null,
    },
  });
  const parsed = raCmfPredictionSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn("[ra-cmf] invalid prediction response", { callId, issues: parsed.error.issues.length });
    throw new AppError("RA_CMF_INVALID_RESPONSE", "The RA-CMF service returned a response that does not match the contract.", 502);
  }
  const p = parsed.data;
  const score = await prisma.leadScore.create({
    data: {
      leadId: call.leadId,
      organizationId: user.organizationId,
      source: "RA_CMF",
      readiness: READINESS_LABEL_TO_ENUM[p.predictions.readiness.label],
      score: Math.round(p.predictions.readiness.score * 100),
      modelVersion: p.model_version,
      analysisId: null,
      explanation: {
        callId,
        predictions: p.predictions,
        reliability: p.reliability,
        fusion_weights: p.fusion_weights,
        uncertainty: p.uncertainty,
        signals: p.signals ?? null,
        warnings: p.warnings ?? [],
        notice: p.notice ?? null,
        latency_ms: p.latency_ms ?? null,
        requestedById: user.id,
      },
    },
  });
  return toPublic(score);
}
