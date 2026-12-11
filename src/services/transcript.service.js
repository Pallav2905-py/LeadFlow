import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { getFilePath } from "@/lib/storage";
import { CALL_LANGUAGES, formatCallId, labelOf } from "@/constants";
import { logActivity } from "@/services/activity.service";
import { loadCallForUser } from "@/services/call.service";
import { hashTranscript } from "@/services/ai-analysis.service";
import { assertSttAvailable, getSttStatus, STT_FAILOVER_CODES } from "@/services/stt";

/** Has the transcript changed since the latest completed analysis? */
async function isAnalysisOutdated(callId, text) {
  const latest = await prisma.aIAnalysis.findFirst({
    where: { callId, status: "COMPLETED" },
    orderBy: { createdAt: "desc" },
    select: { transcriptHash: true },
  });
  return Boolean(latest && latest.transcriptHash !== hashTranscript(text));
}

/**
 * Correct an automatically generated transcript. Transcripts are only ever
 * created from the recording; a person can fix recognition errors afterwards.
 * Changing the text after an analysis marks the analysis outdated (the user
 * decides whether to re-analyze).
 */
export async function correctTranscript(user, callId, { text, language }) {
  const call = await loadCallForUser(user, callId, { transcript: true });
  const existing = call.transcript;
  if (!existing) {
    throw new AppError(
      "NO_TRANSCRIPT",
      "This call has no transcript yet. Transcripts are created automatically from the uploaded recording.",
      409
    );
  }
  if (existing.text === text && (existing.language ?? null) === (language ?? null)) return existing;

  const transcript = await prisma.transcript.update({
    where: { id: existing.id },
    data: {
      text,
      language: language ?? existing.language ?? null,
      ...(existing.text !== text ? { isCorrected: true, correctedById: user.id } : {}),
    },
  });
  await prisma.call.update({
    where: { id: callId },
    data: { analysisOutdated: await isAnalysisOutdated(callId, text) },
  });
  await logActivity({
    organizationId: user.organizationId,
    leadId: call.leadId,
    userId: user.id,
    type: "TRANSCRIPT_EDITED",
    description: `Transcript of ${formatCallId(call.callNumber)} corrected`,
    metadata: { callId },
  });
  return transcript;
}

/** A transcription that has been "processing" this long was interrupted (e.g. a server restart). */
const STALE_PROCESSING_MS = 10 * 60 * 1000;
const isStaleProcessing = (call) =>
  call.transcriptStatus === "PROCESSING" && Date.now() - new Date(call.updatedAt).getTime() > STALE_PROCESSING_MS;

/**
 * Mark a freshly uploaded recording for automatic transcription.
 * Returns true when transcription should start (the caller runs
 * runAutoTranscription after the response is sent).
 */
export async function queueAutoTranscription(callId) {
  const status = getSttStatus();
  if (!status.canGenerate) {
    await prisma.call.update({
      where: { id: callId },
      data: { transcriptStatus: "FAILED", transcriptError: `Automatic transcription is not configured: ${status.setupHint}` },
    });
    return false;
  }
  await prisma.call.update({ where: { id: callId }, data: { transcriptStatus: "PROCESSING", transcriptError: null } });
  return true;
}

/** Background part of automatic transcription. Never throws; failures are stored on the call. */
export async function runAutoTranscription(user, callId) {
  try {
    await generateTranscript(user, callId, { auto: true });
  } catch (error) {
    console.error("[stt:auto] transcription failed", { callId, code: error?.code ?? "UNKNOWN" });
    // generateTranscript records most failures itself; make sure the call never stays "processing".
    await prisma.call
      .updateMany({
        where: { id: callId, transcriptStatus: "PROCESSING" },
        data: { transcriptStatus: "FAILED", transcriptError: "Automatic transcription failed. Use “Retry transcription”." },
      })
      .catch(() => {});
  }
}

/**
 * Transcribe the call's recording with the configured STT provider.
 * Runs automatically after a recording is uploaded (auto: true), or when a
 * user clicks "Retry transcription" / "Re-transcribe".
 */
export async function generateTranscript(user, callId, { replace = false, auto = false } = {}) {
  const providers = assertSttAvailable();
  const call = await loadCallForUser(user, callId, { transcript: { select: { id: true } } });
  if (!call.recording?.storageKey) {
    throw new AppError("NO_RECORDING", "Upload a recording first; it is transcribed automatically.", 400);
  }
  if (!auto) {
    if (call.transcript && !replace) {
      throw new AppError("TRANSCRIPT_EXISTS", "This call already has a transcript. Confirm to replace it.", 409);
    }
    if (call.transcriptStatus === "PROCESSING" && !isStaleProcessing(call)) {
      throw new AppError("TRANSCRIPT_IN_PROGRESS", "The recording is already being transcribed.", 409);
    }
    enforceRateLimit(`stt:${user.id}`, LIMITS.stt.limit, LIMITS.stt.windowMs, "Too many transcription requests. Please wait a minute.");
  }

  const filePath = getFilePath(call.recording.storageKey);
  const buffer = await fs.readFile(filePath).catch(() => null);
  if (!buffer) throw new AppError("RECORDING_MISSING", "The recording file could not be found on the server.", 404);

  await prisma.call.update({ where: { id: callId }, data: { transcriptStatus: "PROCESSING", transcriptError: null } });

  const input = {
    filePath,
    buffer,
    extension: path.extname(call.recording.storageKey).slice(1),
    mimeType: call.recording.mimeType,
    sizeBytes: call.recording.sizeBytes,
    durationSeconds: call.recording.durationSeconds ?? call.durationSeconds ?? null,
    originalName: call.recording.originalName,
    languageHint: call.language === "UNKNOWN" ? null : { label: labelOf(CALL_LANGUAGES, call.language), sttCode: CALL_LANGUAGES[call.language]?.sttCode },
  };

  let result;
  let provider;
  try {
    // Try the providers in order; a service failure moves on to the next one.
    for (const [index, candidate] of providers.entries()) {
      try {
        result = await candidate.transcribe(input);
        provider = candidate;
        break;
      } catch (error) {
        const canFailOver = error instanceof AppError && STT_FAILOVER_CODES.includes(error.code) && index < providers.length - 1;
        if (!canFailOver) throw error;
        console.warn(`[stt] provider ${index + 1} failed (${error.code}); trying the next one`, { callId });
      }
    }
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Transcription failed. Please try again.";
    await prisma.call.update({
      where: { id: callId },
      data: { transcriptStatus: call.transcript ? "COMPLETED" : "FAILED", transcriptError: message.slice(0, 500) },
    });
    throw error;
  }

  const data = {
    text: result.text,
    language: result.language ?? labelOf(CALL_LANGUAGES, call.language),
    source: provider.source,
    confidence: result.confidence,
    isCorrected: false,
    correctedById: null,
    warnings: result.warnings ?? [],
  };
  const transcript = call.transcript
    ? await prisma.transcript.update({ where: { id: call.transcript.id }, data })
    : await prisma.transcript.create({ data: { ...data, callId, organizationId: user.organizationId } });

  await prisma.call.update({
    where: { id: callId },
    data: {
      transcriptStatus: "COMPLETED",
      transcriptError: null,
      analysisOutdated: await isAnalysisOutdated(callId, result.text),
    },
  });
  await logActivity({
    organizationId: user.organizationId,
    leadId: call.leadId,
    userId: user.id,
    type: "TRANSCRIPT_ADDED",
    description: `Transcript ${call.transcript ? "regenerated" : "generated"} automatically from the recording of ${formatCallId(call.callNumber)}`,
    metadata: { callId },
  });
  return transcript;
}
