"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, AudioLines, FileAudio, Loader2, Pencil, RefreshCw, Save, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { CopyButton } from "@/components/shared/copy-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime, formatNumber } from "@/lib/format";
import { neutralAiText } from "@/lib/neutral-text";
import { CALL_LANGUAGES, TRANSCRIPT_SOURCES, labelOf } from "@/constants";

const MAX_CHARS = 200_000;
const LANGUAGE_SUGGESTIONS = Object.values(CALL_LANGUAGES).map((l) => l.label);

const SPEAKER = /^\s*([A-Za-zऀ-ॿ][\wऀ-ॿ .'-]{0,30}):\s?(.*)$/;

/** Render transcript lines, bolding "Agent:" / "Customer:" style labels. */
export function TranscriptText({ text, className }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className={className}>
      {lines.map((line, i) => {
        const match = line.match(SPEAKER);
        if (!line.trim()) return <div key={i} className="h-3" />;
        return (
          <p key={i} className="leading-relaxed">
            {match ? (
              <>
                <span className="font-semibold text-foreground">{match[1]}:</span> {match[2]}
              </>
            ) : (
              line
            )}
          </p>
        );
      })}
    </div>
  );
}

function counts(text) {
  const trimmed = text.trim();
  return { chars: trimmed.length, words: trimmed ? trimmed.split(/\s+/).length : 0 };
}

/** Correct recognition errors in an automatic transcript (it cannot be created by hand). */
function TranscriptEditor({ initialText, initialLanguage = "", onCancel, onSaved, callId }) {
  const [text, setText] = useState(initialText);
  const [language, setLanguage] = useState(initialLanguage);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const { chars, words } = counts(text);

  async function save() {
    if (!text.trim()) {
      setError("Transcript text is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/calls/${callId}/transcript`, {
        method: "PUT",
        body: { text, language: language.trim() || null },
      });
      onSaved?.();
    } catch (err) {
      setError(err.fields?.text ?? err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-1.5 sm:max-w-xs">
        <Label htmlFor="transcript-language">Language</Label>
        <Input
          id="transcript-language"
          list="transcript-language-options"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          placeholder="e.g. Hindi-English"
          maxLength={60}
        />
        <datalist id="transcript-language-options">
          {LANGUAGE_SUGGESTIONS.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="transcript-text">Correct the transcript</Label>
        <Textarea
          id="transcript-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={16}
          maxLength={MAX_CHARS}
          aria-invalid={Boolean(error)}
          className="font-mono text-[13px] leading-relaxed"
        />
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Fix misheard words or speaker labels only. The original was generated from the recording.
          </span>
          <span className="tabular-nums">
            {formatNumber(words)} words · {formatNumber(chars)} / {formatNumber(MAX_CHARS)} characters
          </span>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save correction
        </Button>
      </div>
    </div>
  );
}

function TranscribeButton({ call, stt, hasTranscript, onDone, variant = "secondary" }) {
  const [busy, setBusy] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);

  async function generate(replace = false) {
    setBusy(true);
    const id = toast.loading(stt.fast ? "Transcribing the recording…" : "Transcribing the recording… this can take a minute.");
    try {
      await apiFetch(`/api/calls/${call.id}/transcript/generate`, { method: "POST", body: { replace } });
      toast.success("Transcript generated from the recording.", { id });
    } catch (error) {
      toast.error(error.message, { id });
    } finally {
      setBusy(false);
      onDone?.();
    }
  }

  if (!call.recording || !stt.canGenerate) return null;
  const label = hasTranscript ? "Re-transcribe" : call.transcriptStatus === "FAILED" ? "Retry transcription" : "Transcribe recording";
  return (
    <>
      <Button
        variant={variant}
        size="sm"
        disabled={busy || call.transcriptStatus === "PROCESSING"}
        onClick={() => (hasTranscript ? setConfirmReplace(true) : generate(false))}
      >
        {busy ? <Loader2 className="animate-spin" /> : hasTranscript ? <RefreshCw /> : <AudioLines />}
        {label}
      </Button>
      <ConfirmDialog
        open={confirmReplace}
        onOpenChange={setConfirmReplace}
        title="Transcribe the recording again?"
        description="The current transcript, including any corrections, is replaced by a new automatic transcript of the recording."
        confirmLabel="Re-transcribe"
        onConfirm={() => generate(true)}
      />
    </>
  );
}

export function ProcessingNotice({ stt }) {
  return (
    <p role="status" className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800 ring-1 ring-blue-200">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      Transcribing the recording… {stt.fast ? "This takes a few seconds" : "This usually takes under a minute"}; the page updates automatically.
    </p>
  );
}

function ErrorNotice({ message, hasTranscript }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        {hasTranscript ? "Transcribing the latest recording failed; the transcript below is from an earlier attempt. " : "Automatic transcription failed: "}
        {neutralAiText(message)}
      </span>
    </p>
  );
}

export function TranscriptPanel({ call, stt, aiConfigured, hasAnalysis }) {
  const router = useRouter();
  const transcript = call.transcript;
  const [editing, setEditing] = useState(false);
  const stats = useMemo(() => counts(transcript?.text ?? ""), [transcript?.text]);
  const processing = call.transcriptStatus === "PROCESSING";

  function saved() {
    setEditing(false);
    toast.success("Correction saved", {
      description: hasAnalysis ? "The existing analysis may now be outdated. Re-analyze when ready." : undefined,
    });
    router.refresh();
  }

  if (!transcript) {
    return (
      <Card className="gap-5 px-5 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Transcript</h2>
            <p className="text-sm text-muted-foreground">
              Transcripts are generated automatically from the call recording (English, Hindi, Marathi and code-mixed speech).
            </p>
          </div>
          {!processing && <TranscribeButton call={call} stt={stt} hasTranscript={false} onDone={() => router.refresh()} variant="default" />}
        </div>
        {!call.recording ? (
          <EmptyState
            compact
            icon={FileAudio}
            title="No recording yet"
            description="Upload the call recording on the Overview tab. It is transcribed automatically as soon as the upload finishes."
          >
            <Button variant="secondary" size="sm" asChild>
              <Link href={`/calls/${call.id}?tab=overview`} scroll={false}>
                <Upload /> Go to recording upload
              </Link>
            </Button>
          </EmptyState>
        ) : processing ? (
          <ProcessingNotice stt={stt} />
        ) : !stt.canGenerate ? (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Automatic transcription is not configured: {stt.setupHint}
          </p>
        ) : call.transcriptStatus === "FAILED" && call.transcriptError ? (
          <ErrorNotice message={call.transcriptError} />
        ) : (
          <p className="text-sm text-muted-foreground">This recording has not been transcribed yet.</p>
        )}
        {call.recording && stt.canGenerate && <p className="text-xs text-muted-foreground">{stt.notes}</p>}
      </Card>
    );
  }

  return (
    <Card className="gap-5 px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h2 className="text-base font-semibold">Transcript</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge tone={transcript.source === "MANUAL" ? "slate" : "indigo"}>{labelOf(TRANSCRIPT_SOURCES, transcript.source)}</Badge>
            {transcript.isCorrected && <Badge tone="green">Corrected{call.transcriptCorrectedByName ? ` by ${call.transcriptCorrectedByName}` : ""}</Badge>}
            {transcript.language && <Badge tone="blue">{transcript.language}</Badge>}
            {typeof transcript.confidence === "number" && <Badge tone="slate">Confidence {Math.round(transcript.confidence * 100)}%</Badge>}
            <span className="tabular-nums">
              {formatNumber(stats.words)} words · {formatNumber(stats.chars)} characters
            </span>
            <span>· Updated {formatDateTime(transcript.updatedAt)}</span>
          </div>
        </div>
        {!editing && (
          <div className="flex flex-wrap items-center gap-2">
            <TranscribeButton call={call} stt={stt} hasTranscript onDone={() => router.refresh()} />
            <CopyButton text={transcript.text} variant="secondary" size="sm" label="Copy" ariaLabel="Copy transcript" />
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)} disabled={processing}>
              <Pencil /> Correct
            </Button>
          </div>
        )}
      </div>

      {processing && <ProcessingNotice stt={stt} />}
      {!processing && call.transcriptError && <ErrorNotice message={call.transcriptError} hasTranscript />}

      {!transcript.isCorrected && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Automatic transcript – please review it and correct any recognition errors before relying on the analysis.
        </p>
      )}
      {transcript.warnings?.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          {transcript.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}

      {editing ? (
        <TranscriptEditor
          callId={call.id}
          initialText={transcript.text}
          initialLanguage={transcript.language ?? ""}
          onCancel={() => setEditing(false)}
          onSaved={saved}
        />
      ) : (
        <>
          <div className="max-h-[560px] overflow-y-auto rounded-lg border bg-subtle/40 px-4 py-3">
            <TranscriptText text={transcript.text} className="space-y-1 text-sm text-slate-700" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-ai-soft/50 px-4 py-3 ring-1 ring-indigo-100">
            <p className="flex items-center gap-2 text-sm text-indigo-900">
              <Sparkles className="size-4 text-ai" aria-hidden="true" />
              {call.analysisOutdated
                ? "The transcript changed after the last analysis."
                : hasAnalysis
                  ? "This call has been analyzed."
                  : "Ready for AI conversation analysis."}
            </p>
            <Button variant="ai" size="sm" asChild>
              <Link href={`/calls/${call.id}?tab=analysis`} scroll={false}>
                <Sparkles /> {hasAnalysis ? "View analysis" : aiConfigured ? "Analyze conversation" : "AI analysis"}
              </Link>
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

