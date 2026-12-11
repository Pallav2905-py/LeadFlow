"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Download, FileSpreadsheet, Loader2, UploadCloud, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/shared/form-field";
import { Badge } from "@/components/shared/status-badge";
import { useTeam } from "@/hooks/use-team";
import { apiFetch, uploadWithProgress } from "@/lib/client-api";
import { csvSafe, downloadCsv } from "@/lib/csv";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import Papa from "papaparse";

const STEPS = ["Upload file", "Map columns", "Review", "Done"];

function Stepper({ step }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Import steps">
      {STEPS.map((label, i) => (
        <li key={label} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
          <span
            className={cn(
              "flex size-6 items-center justify-center rounded-full text-xs font-semibold",
              i < step ? "bg-green-600 text-white" : i === step ? "bg-primary text-white" : "bg-slate-100 text-slate-500"
            )}
          >
            {i < step ? "✓" : i + 1}
          </span>
          <span className={i === step ? "font-medium text-foreground" : "text-muted-foreground"}>{label}</span>
          {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

/* Step 1 */
function UploadStep({ maxImportMb, onParsed }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  async function upload(file) {
    if (!file) return;
    setError(null);
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["csv", "xlsx"].includes(ext)) return setError("Choose a .csv or .xlsx file.");
    if (file.size > maxImportMb * 1024 * 1024) return setError(`The file is ${formatBytes(file.size)}. The limit is ${maxImportMb} MB.`);
    const form = new FormData();
    form.append("file", file);
    try {
      setProgress(0);
      const data = await uploadWithProgress("/api/leads/import/parse", form, setProgress);
      onParsed(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <Card className="gap-5 px-5 py-5">
      <div
        role="button"
        tabIndex={0}
        aria-label="Choose a CSV or Excel file"
        onClick={() => progress === null && inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          upload(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
          dragging ? "border-primary bg-primary-soft/50" : "border-border hover:bg-subtle/60"
        )}
      >
        {progress !== null ? <Loader2 className="size-8 animate-spin text-primary" /> : <UploadCloud className="size-8 text-primary" aria-hidden="true" />}
        <div className="space-y-1">
          <p className="font-medium">{progress !== null ? `Reading file… ${progress}%` : "Drop a file here or click to choose"}</p>
          <p className="text-sm text-muted-foreground">
            CSV or Excel (.xlsx), up to {maxImportMb} MB and 2,000 rows. The first row must contain column names.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <XCircle className="size-4" /> {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-subtle/60 px-4 py-3 text-sm">
        <span className="flex items-center gap-2 text-slate-700">
          <FileSpreadsheet className="size-4 text-green-700" aria-hidden="true" /> Not sure about the format? Start from the template.
        </span>
        <Button variant="secondary" size="sm" asChild>
          <a href="/templates/leads-template.csv" download>
            <Download /> Download template
          </a>
        </Button>
      </div>
    </Card>
  );
}

/* Step 2 */
function MappingStep({ parsed, mapping, setMapping, onBack, onNext, busy }) {
  const sample = parsed.rows.slice(0, 3);
  const mappedHeaders = new Set(Object.values(mapping));
  const missingName = !mapping.name;
  const missingContact = !mapping.phone && !mapping.email;

  return (
    <Card className="gap-5 px-5 py-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">Match your columns to LeadFlow fields</h2>
        <p className="text-sm text-muted-foreground">
          {parsed.fileName} · {parsed.rows.length} row{parsed.rows.length === 1 ? "" : "s"} · {parsed.headers.length} columns. We matched what we could; check and adjust.
        </p>
      </div>
      <div className="divide-y rounded-lg border">
        {parsed.fields.map((field) => {
          const header = mapping[field.key] ?? "";
          return (
            <div key={field.key} className="grid gap-2 px-4 py-3 sm:grid-cols-[200px_240px_minmax(0,1fr)] sm:items-center">
              <Label htmlFor={`map-${field.key}`} className="text-sm">
                {field.label}
                {field.required && <span className="text-destructive"> *</span>}
                {(field.key === "phone" || field.key === "email") && <span className="text-xs font-normal text-muted-foreground"> (phone or email)</span>}
              </Label>
              <NativeSelect
                id={`map-${field.key}`}
                value={header}
                onChange={(e) => setMapping((m) => ({ ...m, [field.key]: e.target.value || undefined }))}
                className="h-8 text-[13px]"
              >
                <option value="">— Don&apos;t import —</option>
                {parsed.headers.map((h) => (
                  <option key={h} value={h} disabled={mappedHeaders.has(h) && h !== header}>
                    {h}
                  </option>
                ))}
              </NativeSelect>
              <p className="truncate text-xs text-muted-foreground" title={header ? sample.map((r) => r[header]).join(" · ") : undefined}>
                {header ? sample.map((r) => r[header] || "∅").join(" · ") : "Not imported"}
              </p>
            </div>
          );
        })}
      </div>
      {(missingName || missingContact) && (
        <p role="alert" className="flex items-center gap-2 text-sm text-amber-800">
          <AlertTriangle className="size-4" />
          {missingName ? "Choose the column with the lead's full name." : "Choose a column for phone or email – every lead needs one."}
        </p>
      )}
      <div className="flex justify-between gap-2">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          <ArrowLeft /> Choose another file
        </Button>
        <Button onClick={onNext} disabled={busy || missingName || missingContact}>
          {busy ? <Loader2 className="animate-spin" /> : null} Check rows <ArrowRight />
        </Button>
      </div>
    </Card>
  );
}

const STATUS_BADGE = {
  valid: { tone: "green", label: "Ready" },
  duplicate: { tone: "amber", label: "Duplicate" },
  invalid: { tone: "red", label: "Error" },
};

/* Step 3 */
function ReviewStep({ preview, isAdmin, currentUserId, options, setOptions, onBack, onImport, busy }) {
  const { users } = useTeam(isAdmin);
  const [filter, setFilter] = useState("all");
  const rows = useMemo(() => preview.results.filter((r) => filter === "all" || r.status === filter), [preview, filter]);
  const toImport = preview.counts.valid + (options.duplicates === "import" ? preview.counts.duplicate : 0);
  const filters = [
    { value: "all", label: "All", count: preview.counts.total },
    { value: "valid", label: "Ready", count: preview.counts.valid },
    { value: "duplicate", label: "Duplicates", count: preview.counts.duplicate },
    { value: "invalid", label: "Errors", count: preview.counts.invalid },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="gap-1 px-5 py-4">
          <p className="text-xs text-muted-foreground">Ready to import</p>
          <p className="text-2xl font-semibold text-green-700 tabular-nums">{preview.counts.valid}</p>
        </Card>
        <Card className="gap-1 px-5 py-4">
          <p className="text-xs text-muted-foreground">Possible duplicates</p>
          <p className="text-2xl font-semibold text-amber-700 tabular-nums">{preview.counts.duplicate}</p>
        </Card>
        <Card className="gap-1 px-5 py-4">
          <p className="text-xs text-muted-foreground">Rows with errors (will be skipped)</p>
          <p className="text-2xl font-semibold text-red-700 tabular-nums">{preview.counts.invalid}</p>
        </Card>
      </div>

      <Card className="gap-5 px-5 py-5">
        <div className="grid gap-6 md:grid-cols-2">
          <fieldset className="space-y-2" disabled={preview.counts.duplicate === 0}>
            <legend className="mb-2 text-sm font-medium">Duplicates (same phone or email)</legend>
            <RadioGroup value={options.duplicates} onValueChange={(v) => setOptions((o) => ({ ...o, duplicates: v }))}>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="skip" id="dup-skip" />
                <Label htmlFor="dup-skip" className="font-normal">
                  Skip them (recommended)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="import" id="dup-import" />
                <Label htmlFor="dup-import" className="font-normal">
                  Import them anyway as new leads
                </Label>
              </div>
            </RadioGroup>
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="import-assignee">Assign imported leads to</Label>
            <NativeSelect
              id="import-assignee"
              value={options.assignedToId}
              onChange={(e) => setOptions((o) => ({ ...o, assignedToId: e.target.value }))}
              className="max-w-xs"
            >
              <option value="">Unassigned</option>
              {isAdmin ? (
                users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                    {u.id === currentUserId ? " (me)" : ""}
                  </option>
                ))
              ) : (
                <option value={currentUserId}>Me</option>
              )}
            </NativeSelect>
          </div>
        </div>
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap gap-1 border-b px-4 py-2" role="group" aria-label="Filter rows">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[13px] font-medium",
                filter === f.value ? "bg-primary-soft text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {f.label} <span className="tabular-nums">{f.count}</span>
            </button>
          ))}
        </div>
        <Table containerClassName="max-h-[480px] overflow-auto" className="min-w-[860px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="sticky top-0 bg-background pl-4 text-xs">Row</TableHead>
              <TableHead className="sticky top-0 bg-background text-xs">Status</TableHead>
              <TableHead className="sticky top-0 bg-background text-xs">Name</TableHead>
              <TableHead className="sticky top-0 bg-background text-xs">Phone</TableHead>
              <TableHead className="sticky top-0 bg-background text-xs">Email</TableHead>
              <TableHead className="sticky top-0 bg-background pr-4 text-xs">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, 500).map((r) => {
              const badge = STATUS_BADGE[r.status];
              return (
                <TableRow key={r.index}>
                  <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">{r.index + 2}</TableCell>
                  <TableCell>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate text-[13px]">{r.lead.name || "—"}</TableCell>
                  <TableCell className="text-[13px] tabular-nums">{r.lead.phone || "—"}</TableCell>
                  <TableCell className="max-w-[200px] truncate text-[13px]">{r.lead.email || "—"}</TableCell>
                  <TableCell className="pr-4 text-xs">
                    {r.status === "invalid" && <span className="text-red-700">{Object.values(r.errors).join("; ")}</span>}
                    {r.status === "duplicate" &&
                      (r.duplicateOf.type === "existing" ? (
                        <span className="text-amber-800">
                          Matches existing lead{" "}
                          <Link href={`/leads/${r.duplicateOf.id}`} target="_blank" className="underline">
                            {r.duplicateOf.name}
                          </Link>
                        </span>
                      ) : (
                        <span className="text-amber-800">Same as row {r.duplicateOf.row} in this file</span>
                      ))}
                    {r.warnings?.length > 0 && <span className="block text-muted-foreground">{r.warnings.join("; ")}</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {rows.length > 500 && <p className="border-t px-4 py-2 text-xs text-muted-foreground">Showing the first 500 of {rows.length} rows.</p>}
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          <ArrowLeft /> Back to mapping
        </Button>
        <Button onClick={onImport} disabled={busy || toImport === 0}>
          {busy && <Loader2 className="animate-spin" />} Import {toImport} lead{toImport === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}

/* Step 4 */
function DoneStep({ result, parsed, onRestart }) {
  function downloadRejected() {
    const rows = result.rejected.map((r) => {
      const original = parsed.rows[r.row - 2] ?? {};
      return {
        Row: r.row,
        Errors: Object.values(r.errors ?? {}).join("; "),
        ...Object.fromEntries(Object.entries(original).map(([k, v]) => [k, csvSafe(v)])),
      };
    });
    downloadCsv(Papa.unparse(rows), "rejected-rows.csv");
  }

  return (
    <Card className="items-center gap-5 px-6 py-10 text-center">
      <CheckCircle2 className="size-10 text-green-600" aria-hidden="true" />
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">
          {result.imported} lead{result.imported === 1 ? "" : "s"} imported
        </h2>
        <p className="text-sm text-muted-foreground">
          {result.skipped} duplicate{result.skipped === 1 ? "" : "s"} skipped · {result.rejected.length} row{result.rejected.length === 1 ? "" : "s"} with errors
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/leads?sort=createdAt&dir=desc">View leads</Link>
        </Button>
        {result.rejected.length > 0 && (
          <Button variant="secondary" onClick={downloadRejected}>
            <Download /> Download rows with errors
          </Button>
        )}
        <Button variant="ghost" onClick={onRestart}>
          Import another file
        </Button>
      </div>
    </Card>
  );
}

export function ImportWizard({ isAdmin, currentUserId, maxImportMb }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [parsed, setParsed] = useState(null);
  const [mapping, setMapping] = useState({});
  const [preview, setPreview] = useState(null);
  const [options, setOptions] = useState({ duplicates: "skip", assignedToId: "" });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const cleanMapping = () => Object.fromEntries(Object.entries(mapping).filter(([, v]) => v));

  async function runPreview() {
    setBusy(true);
    try {
      const data = await apiFetch("/api/leads/import/preview", { method: "POST", body: { mapping: cleanMapping(), rows: parsed.rows } });
      setPreview(data);
      setStep(2);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    setBusy(true);
    try {
      const data = await apiFetch("/api/leads/import/commit", {
        method: "POST",
        body: {
          mapping: cleanMapping(),
          rows: parsed.rows,
          duplicates: options.duplicates,
          assignedToId: options.assignedToId || null,
          fileName: parsed.fileName,
        },
      });
      setResult(data);
      setStep(3);
      toast.success(`${data.imported} lead(s) imported`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setStep(0);
    setParsed(null);
    setMapping({});
    setPreview(null);
    setResult(null);
    setOptions({ duplicates: "skip", assignedToId: "" });
  }

  return (
    <div className="space-y-6">
      <Stepper step={step} />
      {step === 0 && (
        <UploadStep
          maxImportMb={maxImportMb}
          onParsed={(data) => {
            setParsed(data);
            setMapping(data.mapping);
            setStep(1);
          }}
        />
      )}
      {step === 1 && parsed && <MappingStep parsed={parsed} mapping={mapping} setMapping={setMapping} onBack={restart} onNext={runPreview} busy={busy} />}
      {step === 2 && preview && (
        <ReviewStep
          preview={preview}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          options={options}
          setOptions={setOptions}
          onBack={() => setStep(1)}
          onImport={runImport}
          busy={busy}
        />
      )}
      {step === 3 && result && <DoneStep result={result} parsed={parsed} onRestart={restart} />}
    </div>
  );
}
