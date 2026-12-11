"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileAudio, ShieldAlert, ShieldCheck, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { AudioPlayer } from "@/components/calls/audio-player";
import { RecordingDropzone, readAudioDuration } from "@/components/calls/recording-dropzone";
import { ProcessingNotice } from "@/components/calls/transcript-panel";
import { uploadWithProgress, apiFetch } from "@/lib/client-api";
import { formatBytes, formatDateTime, formatDuration } from "@/lib/format";
import { CALL_DIRECTIONS, CALL_LANGUAGES, labelOf } from "@/constants";

function Detail({ label, children }) {
  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{children ?? <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}

function RecordingUpload({ call, maxRecordingMb, onDone }) {
  const router = useRouter();
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(call.consentObtained);
  const [consentNote, setConsentNote] = useState("");
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const busy = progress !== null;

  async function upload() {
    if (!file) return;
    if (!consent) {
      setError("Confirm that the customer agreed to recording before uploading.");
      return;
    }
    setError(null);
    const form = new FormData();
    form.append("file", file);
    form.append("consentObtained", "true");
    form.append("consentNote", consentNote);
    try {
      setProgress(0);
      const seconds = await readAudioDuration(file);
      form.append("durationSeconds", seconds != null ? String(seconds) : "");
      const result = await uploadWithProgress(`/api/calls/${call.id}/recording`, form, setProgress);
      if (result?.transcription === "STARTED") {
        toast.success("Recording uploaded", { description: "Transcribing it automatically – the Transcript tab updates when it is ready." });
      } else {
        toast.warning("Recording uploaded, but automatic transcription is not configured.", { description: "See Settings → AI & integrations." });
      }
      setFile(null);
      onDone?.();
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="space-y-4">
      <RecordingDropzone file={file} onFileChange={setFile} maxMb={maxRecordingMb} progress={progress} disabled={busy} />
      {!call.consentObtained && (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
          <div className="flex items-start gap-2.5">
            <Checkbox id="upload-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} disabled={busy} className="mt-0.5" />
            <Label htmlFor="upload-consent" className="text-sm leading-snug font-normal text-amber-950">
              The customer agreed to this call being recorded and analyzed.
            </Label>
          </div>
          <Textarea
            value={consentNote}
            onChange={(e) => setConsentNote(e.target.value)}
            placeholder="How was consent given? (optional, e.g. verbal at start of call)"
            rows={2}
            maxLength={500}
            disabled={busy}
            aria-label="Consent note"
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button onClick={upload} disabled={!file || busy}>
          <Upload /> {busy ? `Uploading… ${progress}%` : "Upload recording"}
        </Button>
      </div>
    </div>
  );
}

export function CallOverview({ call, canManageRecording, maxRecordingMb, stt }) {
  const router = useRouter();
  const [replacing, setReplacing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const recording = call.recording;

  async function deleteRecording() {
    try {
      await apiFetch(`/api/calls/${call.id}/recording`, { method: "DELETE" });
      toast.success("Recording deleted");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card className="gap-2 px-5 py-5">
        <h2 className="text-base font-semibold">Call details</h2>
        <dl className="divide-y">
          <Detail label="Call ID">{call.displayId}</Detail>
          <Detail label="Date and time">{formatDateTime(call.callDate)}</Detail>
          <Detail label="Duration">{call.durationSeconds != null ? formatDuration(call.durationSeconds) : null}</Detail>
          <Detail label="Direction">{labelOf(CALL_DIRECTIONS, call.direction)}</Detail>
          <Detail label="Language">{labelOf(CALL_LANGUAGES, call.language)}</Detail>
          <Detail label="Sales rep">{call.createdBy?.name}</Detail>
          <Detail label="Other participants">{call.participants?.length ? call.participants.join(", ") : null}</Detail>
          <Detail label="Notes">{call.notes ? <span className="whitespace-pre-wrap">{call.notes}</span> : null}</Detail>
        </dl>
      </Card>

      <div className="space-y-6">
        <Card className="gap-3 px-5 py-5">
          <h2 className="text-base font-semibold">Recording consent</h2>
          {call.consentObtained ? (
            <div className="flex items-start gap-3 rounded-lg bg-green-50 p-3 ring-1 ring-green-200">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden="true" />
              <div className="space-y-0.5 text-sm">
                <p className="font-medium text-green-900">Consent confirmed</p>
                <p className="text-green-800">
                  {call.consentConfirmedByName ? `By ${call.consentConfirmedByName}` : "Confirmed"}
                  {call.consentConfirmedAt ? ` on ${formatDateTime(call.consentConfirmedAt)}` : ""}
                </p>
                {call.consentNote && <p className="text-green-800">“{call.consentNote}”</p>}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden="true" />
              <p className="text-sm text-slate-700">
                Consent not recorded. A recording can only be attached after confirming the customer agreed.
              </p>
            </div>
          )}
        </Card>

        <Card className="gap-4 px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Recording</h2>
            {recording && canManageRecording && !replacing && (
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setReplacing(true)}>
                  <Upload /> Replace
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete
                </Button>
              </div>
            )}
          </div>
          {recording && !replacing ? (
            <>
              <AudioPlayer src={`/api/calls/${call.id}/recording`} knownDuration={recording.durationSeconds ?? call.durationSeconds ?? 0} />
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <FileAudio className="size-3.5" aria-hidden="true" />
                <span className="max-w-full truncate">{recording.originalName}</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(recording.sizeBytes)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Uploaded {formatDateTime(recording.uploadedAt)}
                  {call.recordingUploadedByName ? ` by ${call.recordingUploadedByName}` : ""}
                </span>
              </p>
              {call.transcriptStatus === "PROCESSING" && <ProcessingNotice stt={stt} />}
              {call.transcriptStatus !== "PROCESSING" && call.transcriptError && (
                <p role="alert" className="text-sm text-red-700">
                  Automatic transcription failed.{" "}
                  <Link href={`/calls/${call.id}?tab=transcript`} scroll={false} className="font-medium underline underline-offset-2">
                    See the Transcript tab
                  </Link>
                </p>
              )}
            </>
          ) : (
            <>
              {!recording && (
                <EmptyState
                  compact
                  icon={FileAudio}
                  title="No recording attached"
                  description={`Upload an MP3, WAV, M4A or OGG file up to ${maxRecordingMb} MB. Recordings are stored privately on this server.`}
                />
              )}
              <RecordingUpload call={call} maxRecordingMb={maxRecordingMb} onDone={() => setReplacing(false)} />
              {replacing && (
                <Button variant="ghost" size="sm" onClick={() => setReplacing(false)}>
                  Cancel
                </Button>
              )}
            </>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this recording?"
        description="The audio file is removed from the server. The transcript and analyses stay. This cannot be undone."
        confirmLabel="Delete recording"
        onConfirm={deleteRecording}
      />
    </div>
  );
}
