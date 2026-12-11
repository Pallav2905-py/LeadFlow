import "server-only";
import path from "node:path";
import { fileTypeFromBuffer } from "file-type";

import { prisma } from "@/lib/prisma";
import { escapeRegex } from "@/lib/query";
import { AppError, Errors } from "@/lib/errors";
import { assertLeadAccess, isAdmin, leadRelationScope } from "@/lib/permissions";
import { deleteFile, saveFile } from "@/lib/storage";
import { maxRecordingBytes, env } from "@/lib/env";
import { formatCallId, labelOf, CALL_OUTCOMES } from "@/constants";
import { logActivity } from "@/services/activity.service";
import { publicTranscript } from "@/lib/public-transcript";

/**
 * Allowed recording formats. Extension, declared MIME type and the detected
 * file signature (magic bytes) must all agree.
 */
const AUDIO_FORMATS = {
  mp3: { mime: "audio/mpeg", mimes: ["audio/mpeg", "audio/mp3", "audio/mpeg3", "audio/x-mpeg-3"], signatures: ["mp3"] },
  wav: { mime: "audio/wav", mimes: ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"], signatures: ["wav"] },
  m4a: { mime: "audio/mp4", mimes: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "video/mp4"], signatures: ["m4a", "mp4"] },
  ogg: { mime: "audio/ogg", mimes: ["audio/ogg", "application/ogg", "audio/opus", "audio/vorbis"], signatures: ["ogg", "oga", "opus", "spx"] },
};
// Some browsers/OSes send an empty or generic MIME type; the signature check still applies.
const GENERIC_MIMES = ["", "application/octet-stream"];

const CALL_LIST_INCLUDE = {
  lead: { select: { id: true, name: true, company: true } },
  transcript: { select: { id: true } },
};

/** Atomically reserve the next per-organization call number. */
async function nextCallNumber(organizationId, db = prisma) {
  const org = await db.organization.update({
    where: { id: organizationId },
    data: { callCounter: { increment: 1 } },
    select: { callCounter: true },
  });
  return org.callCounter;
}

async function loadLeadForCall(user, leadId) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId: user.organizationId },
    select: { id: true, organizationId: true, assignedToId: true, status: true, lastContactedAt: true, name: true },
  });
  assertLeadAccess(user, lead);
  return lead;
}

/** Load a call the user may access (via its lead). */
export async function loadCallForUser(user, callId, include) {
  const call = await prisma.call.findFirst({
    where: { id: callId, ...leadRelationScope(user) },
    include,
  });
  if (!call) throw Errors.notFound("Call");
  return call;
}

export function buildCallWhere(user, query = {}) {
  const and = [leadRelationScope(user)];
  if (query.q) {
    const or = [{ lead: { is: { name: { contains: escapeRegex(query.q), mode: "insensitive" } } } }];
    const match = query.q.match(/^\s*(?:cl-?)?(\d{3,})\s*$/i);
    if (match) or.push({ callNumber: Number(match[1]) });
    and.push({ OR: or });
  }
  if (query.outcome) and.push({ outcome: query.outcome });
  if (query.language) and.push({ language: query.language });
  if (query.analysis) and.push({ analysisStatus: query.analysis });
  if (query.leadId) and.push({ leadId: query.leadId });
  if (query.from) and.push({ callDate: { gte: new Date(`${query.from}T00:00:00`) } });
  if (query.to) and.push({ callDate: { lte: new Date(`${query.to}T23:59:59.999`) } });
  return { AND: and };
}

export async function listCalls(user, query) {
  const where = buildCallWhere(user, query);
  const [total, items] = await Promise.all([
    prisma.call.count({ where }),
    prisma.call.findMany({
      where,
      orderBy: { callDate: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: CALL_LIST_INCLUDE,
    }),
  ]);
  return { items, total, page: query.page, pageSize: query.pageSize, pageCount: Math.max(1, Math.ceil(total / query.pageSize)) };
}

/** Calls of one lead, newest first. */
export function listLeadCalls(user, leadId) {
  return prisma.call.findMany({
    where: { leadId, ...leadRelationScope(user) },
    orderBy: { callDate: "desc" },
    include: CALL_LIST_INCLUDE,
  });
}

/** Full call for the detail page. */
export async function getCall(user, callId) {
  const call = await loadCallForUser(user, callId, {
    lead: {
      select: { id: true, name: true, company: true, status: true, productInterest: true, assignedToId: true },
    },
    createdBy: { select: { id: true, name: true } },
    transcript: true,
  });
  const userIds = [call.consentConfirmedById, call.recording?.uploadedById, call.transcript?.correctedById].filter(Boolean);
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds }, organizationId: user.organizationId }, select: { id: true, name: true } })
    : [];
  const nameOf = (id) => users.find((u) => u.id === id)?.name ?? null;
  return {
    ...call,
    transcript: publicTranscript(call.transcript),
    displayId: formatCallId(call.callNumber),
    consentConfirmedByName: nameOf(call.consentConfirmedById),
    recordingUploadedByName: nameOf(call.recording?.uploadedById),
    transcriptCorrectedByName: nameOf(call.transcript?.correctedById),
  };
}

function callFields(data, user, existing) {
  const consentChanged = data.consentObtained && !existing?.consentObtained;
  return {
    callDate: data.callDate,
    durationSeconds: data.duration ?? null,
    direction: data.direction,
    language: data.language,
    outcome: data.outcome,
    notes: data.notes,
    participants: data.participants,
    consentObtained: data.consentObtained,
    consentNote: data.consentNote,
    ...(consentChanged ? { consentConfirmedById: user.id, consentConfirmedAt: new Date() } : {}),
    ...(!data.consentObtained ? { consentConfirmedById: null, consentConfirmedAt: null } : {}),
  };
}

/**
 * Log a call. Updates the lead's lastContactedAt and returns
 * `suggestContacted: true` when the lead is still NEW (the UI asks the user).
 */
export async function createCall(user, data) {
  const lead = await loadLeadForCall(user, data.leadId);
  const call = await prisma.$transaction(async (tx) => {
    const callNumber = await nextCallNumber(user.organizationId, tx);
    const created = await tx.call.create({
      data: {
        ...callFields(data, user),
        organizationId: user.organizationId,
        leadId: lead.id,
        callNumber,
        createdById: user.id,
        transcriptStatus: "NONE",
        analysisStatus: "NOT_ANALYZED",
        telephonyProvider: null,
        externalCallId: null,
      },
    });
    if (!lead.lastContactedAt || lead.lastContactedAt < data.callDate) {
      await tx.lead.update({ where: { id: lead.id }, data: { lastContactedAt: data.callDate } });
    }
    await logActivity(
      {
        organizationId: user.organizationId,
        leadId: lead.id,
        userId: user.id,
        type: "CALL_LOGGED",
        description: `${formatCallId(callNumber)} logged · ${labelOf(CALL_OUTCOMES, data.outcome)}`,
        metadata: { callId: created.id },
      },
      tx
    );
    return created;
  });
  return { call, suggestContacted: lead.status === "NEW" };
}

export async function updateCall(user, callId, data) {
  const existing = await loadCallForUser(user, callId);
  if (!data.consentObtained && existing.recording) {
    throw Errors.badRequest("This call has a recording, so recording consent cannot be removed.", {
      fields: { consentObtained: "Delete the recording first to remove consent." },
    });
  }
  return prisma.call.update({ where: { id: callId }, data: callFields(data, user, existing) });
}

export async function deleteCall(user, callId) {
  const call = await loadCallForUser(user, callId);
  if (!isAdmin(user) && call.createdById !== user.id) {
    throw Errors.forbidden("Only admins or the rep who logged the call can delete it.");
  }
  await prisma.$transaction([
    prisma.aIAnalysis.deleteMany({ where: { callId, organizationId: user.organizationId } }),
    prisma.transcript.deleteMany({ where: { callId, organizationId: user.organizationId } }),
    prisma.followUp.updateMany({ where: { callId, organizationId: user.organizationId }, data: { callId: null } }),
    prisma.call.delete({ where: { id: callId } }),
  ]);
  if (call.recording?.storageKey) await deleteFile(call.recording.storageKey).catch(() => {});
}

/**
 * Validate and store a recording.
 * @param {File} file  from request.formData()
 * @param {{ consentObtained: boolean, consentNote: string|null, durationSeconds: number|null }} options
 */
export async function uploadRecording(user, callId, file, options) {
  const call = await loadCallForUser(user, callId);

  // 1. Consent is mandatory before any recording is stored.
  const consent = call.consentObtained || options.consentObtained;
  if (!consent) {
    throw new AppError(
      "CONSENT_REQUIRED",
      "Confirm that the customer agreed to recording and analysis before uploading.",
      400,
      { fields: { consentObtained: "Consent is required to attach a recording." } }
    );
  }

  // 2. Size.
  if (!file || typeof file.arrayBuffer !== "function" || file.size === 0) {
    throw Errors.badRequest("Choose an audio file to upload.");
  }
  if (file.size > maxRecordingBytes()) {
    throw new AppError("FILE_TOO_LARGE", `Recordings are limited to ${env.MAX_RECORDING_MB} MB.`, 413);
  }

  // 3. Extension.
  const extension = path.extname(String(file.name || "")).slice(1).toLowerCase();
  const format = AUDIO_FORMATS[extension];
  if (!format) throw new AppError("UNSUPPORTED_FILE", "Upload an MP3, WAV, M4A or OGG file.", 415);

  // 4. Declared MIME type.
  const declaredMime = String(file.type || "").toLowerCase();
  if (!GENERIC_MIMES.includes(declaredMime) && !format.mimes.includes(declaredMime)) {
    throw new AppError("UNSUPPORTED_FILE", "The file type does not match its extension.", 415);
  }

  // 5. File signature (magic bytes).
  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !format.signatures.includes(detected.ext)) {
    throw new AppError("UNSUPPORTED_FILE", "The file content is not a valid audio file of this type.", 415);
  }

  // 6. Store under a random name; never use the original name on disk.
  const { storageKey, sizeBytes } = await saveFile({
    buffer,
    folder: "recordings",
    organizationId: user.organizationId,
    extension,
  });

  const now = new Date();
  const originalName = String(file.name).replace(/[^\w.\- ()]/g, "_").slice(0, 120);
  const durationSeconds =
    Number.isInteger(options.durationSeconds) && options.durationSeconds >= 0 ? options.durationSeconds : null;

  try {
    const updated = await prisma.call.update({
      where: { id: callId },
      data: {
        recording: {
          set: {
            storageKey,
            originalName,
            mimeType: format.mime,
            sizeBytes,
            durationSeconds,
            uploadedAt: now,
            uploadedById: user.id,
          },
        },
        ...(call.consentObtained
          ? {}
          : {
              consentObtained: true,
              consentNote: options.consentNote ?? call.consentNote ?? null,
              consentConfirmedById: user.id,
              consentConfirmedAt: now,
            }),
        // Fill an empty duration from the audio metadata.
        ...(call.durationSeconds == null && durationSeconds != null ? { durationSeconds } : {}),
        ...(call.transcriptStatus === "NONE" || call.transcriptStatus === "FAILED" ? { transcriptStatus: "PENDING" } : {}),
      },
    });
    await logActivity({
      organizationId: user.organizationId,
      leadId: call.leadId,
      userId: user.id,
      type: "RECORDING_UPLOADED",
      description: `Recording uploaded for ${formatCallId(call.callNumber)}`,
      metadata: { callId },
    });
    // Replace: delete the previous file only after the new one is saved.
    if (call.recording?.storageKey) await deleteFile(call.recording.storageKey).catch(() => {});
    return updated;
  } catch (error) {
    await deleteFile(storageKey).catch(() => {});
    throw error;
  }
}

export async function deleteRecording(user, callId) {
  const call = await loadCallForUser(user, callId);
  if (!call.recording) throw Errors.notFound("Recording");
  if (!isAdmin(user) && call.createdById !== user.id) {
    throw Errors.forbidden("Only admins or the rep who logged the call can delete the recording.");
  }
  await prisma.call.update({
    where: { id: callId },
    data: {
      recording: { unset: true },
      ...(call.transcriptStatus === "PENDING" || call.transcriptStatus === "FAILED" ? { transcriptStatus: "NONE", transcriptError: null } : {}),
    },
  });
  await deleteFile(call.recording.storageKey).catch(() => {});
}

/** Calls of a lead for pickers (e.g. linking a follow-up to a call). */
export function listCallOptions(user, leadId) {
  return prisma.call.findMany({
    where: { leadId, ...leadRelationScope(user) },
    orderBy: { callDate: "desc" },
    take: 30,
    select: { id: true, callNumber: true, callDate: true, outcome: true },
  });
}
