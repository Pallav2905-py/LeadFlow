"use client";

import { useRef, useState } from "react";
import { FileAudio, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatBytes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export const ACCEPTED_AUDIO = ".mp3,.wav,.m4a,.ogg,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg";
const EXTENSIONS = ["mp3", "wav", "m4a", "ogg"];

/** Read the duration (seconds) from an audio file's metadata in the browser. */
export function readAudioDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    const done = (value) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? Math.round(audio.duration) : null);
    audio.onerror = () => done(null);
    setTimeout(() => done(null), 5000);
    audio.src = url;
  });
}

/**
 * Drag-and-drop zone for one recording with client-side checks
 * (the server checks extension, MIME type, signature and size again).
 */
export function RecordingDropzone({ file, onFileChange, maxMb = 20, progress = null, disabled = false, error }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [duration, setDuration] = useState(null);

  async function choose(selected) {
    setLocalError(null);
    if (!selected) return;
    const ext = selected.name.split(".").pop()?.toLowerCase();
    if (!EXTENSIONS.includes(ext)) {
      setLocalError("Upload an MP3, WAV, M4A or OGG file.");
      return;
    }
    if (selected.size > maxMb * 1024 * 1024) {
      setLocalError(`This file is ${formatBytes(selected.size)}. Recordings are limited to ${maxMb} MB.`);
      return;
    }
    const seconds = await readAudioDuration(selected);
    setDuration(seconds);
    onFileChange(selected, seconds);
  }

  const shownError = localError ?? error;

  if (file) {
    return (
      <div className="space-y-2 rounded-lg border bg-subtle/60 p-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-white text-primary ring-1 ring-border">
            <FileAudio className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatBytes(file.size)}
              {duration ? ` · ${formatDuration(duration)}` : ""}
            </p>
          </div>
          {!disabled && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Remove file"
              onClick={() => {
                setDuration(null);
                onFileChange(null, null);
              }}
            >
              <X />
            </Button>
          )}
        </div>
        {progress !== null && (
          <div className="space-y-1">
            <Progress value={progress} aria-label="Upload progress" />
            <p className="text-xs text-muted-foreground tabular-nums">Uploading… {progress}%</p>
          </div>
        )}
        {shownError && <p className="text-xs font-medium text-red-600">{shownError}</p>}
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          choose(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex w-full flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
          dragging ? "border-primary bg-primary-soft" : "border-slate-300 bg-white hover:bg-subtle",
          shownError && "border-red-300"
        )}
      >
        <UploadCloud className="size-6 text-muted-foreground" aria-hidden="true" />
        <span className="text-sm font-medium text-foreground">Drop a recording here or click to browse</span>
        <span className="text-xs text-muted-foreground">MP3, WAV, M4A or OGG · up to {maxMb} MB</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_AUDIO}
        className="sr-only"
        tabIndex={-1}
        aria-label="Recording file"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {shownError && <p className="mt-1.5 text-xs font-medium text-red-600">{shownError}</p>}
    </div>
  );
}
