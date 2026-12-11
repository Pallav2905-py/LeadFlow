"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileJson, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { uploadWithProgress } from "@/lib/client-api";

/** Admin upload of an evaluation results JSON file (validated on the server). */
export function ResultsUpload() {
  const router = useRouter();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState(null);

  async function upload(file) {
    if (!file) return;
    setErrors(null);
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const { stored } = await uploadWithProgress("/api/research/results", form);
      toast.success(`${stored} result${stored === 1 ? "" : "s"} uploaded`);
      router.refresh();
    } catch (error) {
      const fields = error.fields ? Object.entries(error.fields).map(([path, message]) => `${path}: ${message}`) : [];
      const keys = error.details?.validKeys ? [`Valid keys: ${error.details.validKeys.join(", ")}`] : [];
      setErrors({ message: error.code === "VALIDATION_ERROR" ? "The file does not match the results schema:" : error.message, list: [...fields, ...keys] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FileJson className="size-5 text-ai" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">Upload evaluation results</p>
            <p className="text-xs text-muted-foreground">A .json file following the documented schema (max 1 MB). Every value is checked before it is stored.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" asChild>
            <a href="/api/research/template" download>
              <Download /> Empty template
            </a>
          </Button>
          <Button size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />} Upload JSON
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      {errors && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
          <p className="font-medium">{errors.message}</p>
          {errors.list.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
              {errors.list.slice(0, 12).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
