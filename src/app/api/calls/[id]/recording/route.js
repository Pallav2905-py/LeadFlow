import { Readable } from "node:stream";
import { after } from "next/server";
import { apiError, handleRoute, ok } from "@/lib/api-response";
import { assertObjectId, requireUser } from "@/lib/permissions";
import { getFileStat, getFileStream } from "@/lib/storage";
import { deleteRecording, loadCallForUser, uploadRecording } from "@/services/call.service";
import { parseDuration } from "@/lib/validation/call";
import { queueAutoTranscription, runAutoTranscription } from "@/services/transcript.service";

// Automatic transcription runs after the upload response is sent (see after()).
export const maxDuration = 300;

/**
 * GET /api/calls/:id/recording
 * Streams the audio only to signed-in users of the same organization who can
 * access the lead. Supports HTTP Range requests so the player can seek.
 */
export const GET = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  const call = await loadCallForUser(user, id);
  if (!call.recording) return apiError("NOT_FOUND", "This call has no recording.", 404);

  const stat = await getFileStat(call.recording.storageKey);
  if (!stat) return apiError("NOT_FOUND", "The recording file is missing from storage.", 404);

  const size = stat.sizeBytes;
  const headers = {
    "Content-Type": call.recording.mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    let start = match && match[1] !== "" ? Number(match[1]) : NaN;
    let end = match && match[2] !== "" ? Number(match[2]) : size - 1;
    if (match && match[1] === "" && match[2] !== "") {
      // Suffix range: the last N bytes.
      start = Math.max(0, size - Number(match[2]));
      end = size - 1;
    }
    if (!match || Number.isNaN(start) || start >= size || end < start) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    end = Math.min(end, size - 1);
    const stream = getFileStream(call.recording.storageKey, { start, end });
    return new Response(Readable.toWeb(stream), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const stream = getFileStream(call.recording.storageKey);
  return new Response(Readable.toWeb(stream), { status: 200, headers: { ...headers, "Content-Length": String(size) } });
});

/**
 * POST /api/calls/:id/recording (multipart/form-data)
 * Fields: file, consentObtained ("true"), consentNote, durationSeconds
 * The recording is transcribed automatically once the response has been sent.
 */
export const POST = handleRoute(async (request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  let form;
  try {
    form = await request.formData();
  } catch {
    return apiError("BAD_REQUEST", "Send the recording as multipart form data.", 400);
  }
  const duration = parseDuration(form.get("durationSeconds") ?? "");
  const call = await uploadRecording(user, id, form.get("file"), {
    consentObtained: form.get("consentObtained") === "true",
    consentNote: String(form.get("consentNote") ?? "").trim().slice(0, 500) || null,
    durationSeconds: Number.isFinite(duration) ? duration : null,
  });
  const transcribing = await queueAutoTranscription(id);
  if (transcribing) after(() => runAutoTranscription(user, id));
  return ok(
    {
      call: { id: call.id, recording: call.recording, durationSeconds: call.durationSeconds },
      transcription: transcribing ? "STARTED" : "NOT_CONFIGURED",
    },
    201
  );
});

export const DELETE = handleRoute(async (_request, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  assertObjectId(id, "Call");
  await deleteRecording(user, id);
  return ok({ deleted: true });
});
