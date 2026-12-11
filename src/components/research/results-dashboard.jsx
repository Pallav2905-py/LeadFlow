"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, BarChart3, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChartCard } from "@/components/charts/chart-card";
import { GroupedBarChart, LegendRow, TooltipCard } from "@/components/charts/charts";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/form-field";
import { Badge } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";

/** One colour per experiment, fixed by its position in the plan (never by rank). */
const EXPERIMENT_COLORS = ["#2563EB", "#0D9488", "#F59E0B", "#6366F1", "#EC4899", "#64748B", "#16A34A", "#EA580C", "#0891B2"];
const LANGUAGE_NAMES = { en: "English", hi: "Hindi", mr: "Marathi", "hi-en": "Hindi-English", "mr-en": "Marathi-English" };
const langName = (code) => LANGUAGE_NAMES[code.toLowerCase()] ?? code;
const fmt = (v, digits = 3) => (typeof v === "number" ? Number(v.toFixed(digits)).toString() : "—");

const TH = "text-xs";

function MetricTable({ columns, rows }) {
  return (
    <Table containerClassName="overflow-x-auto">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {columns.map((c, i) => (
            <TableHead key={c} className={i === 0 ? `${TH} pl-0` : `${TH} text-right`}>
              {c}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, r) => (
          <TableRow key={r}>
            {row.map((cell, i) => (
              <TableCell key={i} className={i === 0 ? "pl-0 text-[13px]" : "text-right text-[13px] tabular-nums"}>
                {cell}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ConfusionMatrix({ labels, matrix }) {
  const max = Math.max(1, ...matrix.flat());
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-0.5 text-xs" aria-label="Confusion matrix (rows: true label, columns: predicted label)">
        <thead>
          <tr>
            <th className="p-1 text-left font-normal text-muted-foreground">True ↓ / Pred →</th>
            {labels.map((l) => (
              <th key={l} className="max-w-[90px] truncate p-1 font-medium text-slate-600" title={l}>
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, r) => (
            <tr key={r}>
              <th className="max-w-[120px] truncate p-1 text-left font-medium text-slate-600" title={labels[r]}>
                {labels[r]}
              </th>
              {row.map((value, c) => {
                const share = value / max;
                return (
                  <td
                    key={c}
                    className="size-12 rounded text-center tabular-nums"
                    style={{ background: `rgba(37, 99, 235, ${0.06 + share * 0.84})`, color: share > 0.5 ? "#fff" : "#0F172A" }}
                    title={`True ${labels[r]}, predicted ${labels[c]}: ${value}`}
                  >
                    {value}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Evaluation dashboard. Shows ONLY uploaded results: every chart and table is
 * built from ResearchResult records and stays empty without them.
 */
export function ResultsDashboard({ results, experiments, isAdmin }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(null);
  const colorOf = useMemo(() => Object.fromEntries(experiments.map((e, i) => [e.id, EXPERIMENT_COLORS[i % EXPERIMENT_COLORS.length]])), [experiments]);

  // Latest uploaded result per experiment, in plan order.
  const latest = useMemo(() => {
    const byExperiment = new Map();
    for (const r of results) if (!byExperiment.has(r.experimentId)) byExperiment.set(r.experimentId, r);
    return experiments.filter((e) => byExperiment.has(e.id)).map((e) => ({ experiment: e, result: byExperiment.get(e.id), m: byExperiment.get(e.id).metrics ?? {} }));
  }, [results, experiments]);

  const withMatrix = latest.filter((x) => x.m.classification?.confusion_matrix?.length && x.m.classification?.labels?.length);
  const [matrixId, setMatrixId] = useState(withMatrix[0]?.experiment.id ?? "");

  async function remove(result) {
    try {
      await apiFetch(`/api/research/results/${result.id}`, { method: "DELETE" });
      toast.success("Result deleted");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  if (!results.length) {
    return (
      <div className="rounded-xl border bg-white">
        <EmptyState
          icon={BarChart3}
          tint="slate"
          title="No evaluation results uploaded yet"
          description="Results will appear here once the team uploads an evaluation file."
        />
      </div>
    );
  }

  const short = (e) => e.name.replace(/^Ablation: /, "Abl.: ").replace(/^Robustness: /, "Rob.: ").replace("Conventional multimodal fusion", "MM fusion");

  const cls = latest.filter((x) => ["macro_f1", "precision", "recall"].some((k) => typeof x.m.classification?.[k] === "number"));
  const clsData = cls.map((x) => ({ label: short(x.experiment), fullLabel: x.experiment.name, macro_f1: x.m.classification.macro_f1, precision: x.m.classification.precision, recall: x.m.classification.recall }));

  const languages = [...new Set(latest.flatMap((x) => Object.keys(x.m.classification?.per_language ?? {})))];
  const langData = latest
    .filter((x) => Object.keys(x.m.classification?.per_language ?? {}).length)
    .map((x) => ({ label: short(x.experiment), fullLabel: x.experiment.name, ...Object.fromEntries(languages.map((l) => [l, x.m.classification.per_language[l]?.macro_f1 ?? null])) }));

  const asrRows = latest.flatMap((x) =>
    Object.entries(x.m.asr?.per_language ?? {}).map(([lang, v]) => [x.experiment.name, langName(lang), fmt(v.wer), fmt(v.cer)])
  );
  const calRows = latest.filter((x) => x.m.calibration && (typeof x.m.calibration.ece === "number" || typeof x.m.calibration.brier === "number")).map((x) => [x.experiment.name, fmt(x.m.calibration.ece), fmt(x.m.calibration.brier)]);
  const effRows = latest
    .filter((x) => x.m.efficiency && (typeof x.m.efficiency.latency_ms === "number" || typeof x.m.efficiency.memory_mb === "number"))
    .map((x) => [x.experiment.name, fmt(x.m.efficiency.latency_ms, 1), fmt(x.m.efficiency.memory_mb, 1), x.m.efficiency.hardware ?? "—"]);
  const rcSeries = latest.filter((x) => x.m.uncertainty?.risk_coverage?.length >= 2);
  const outcomeRows = latest
    .filter((x) => x.result.isRealOutcomeData && x.m.outcome_prediction && (typeof x.m.outcome_prediction.roc_auc === "number" || typeof x.m.outcome_prediction.pr_auc === "number"))
    .map((x) => [x.experiment.name, fmt(x.m.outcome_prediction.roc_auc), fmt(x.m.outcome_prediction.pr_auc)]);
  const matrix = withMatrix.find((x) => x.experiment.id === matrixId) ?? withMatrix[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Classification: Macro F1, precision, recall"
          description="Latest uploaded result per experiment (0–1, higher is better)."
          isEmpty={!clsData.length}
          emptyDescription="No classification metrics in the uploaded results."
        >
          <GroupedBarChart
            data={clsData}
            allowDecimals
            domain={[0, 1]}
            series={[
              { key: "macro_f1", label: "Macro F1", color: "#2563EB" },
              { key: "precision", label: "Precision", color: "#0D9488" },
              { key: "recall", label: "Recall", color: "#F59E0B" },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Macro F1 by language"
          description="Per-language performance must be reported separately."
          isEmpty={!langData.length}
          emptyDescription="No per-language breakdown in the uploaded results."
        >
          <GroupedBarChart data={langData} allowDecimals domain={[0, 1]} series={languages.map((l) => ({ key: l, label: langName(l) }))} />
        </ChartCard>
        <ChartCard title="Speech recognition: WER and CER" description="Per language (lower is better)." isEmpty={!asrRows.length} emptyDescription="No ASR metrics uploaded.">
          <MetricTable columns={["Experiment", "Language", "WER", "CER"]} rows={asrRows} />
        </ChartCard>
        <ChartCard title="Calibration: ECE and Brier score" description="Lower is better." isEmpty={!calRows.length} emptyDescription="No calibration metrics uploaded.">
          <MetricTable columns={["Experiment", "ECE", "Brier"]} rows={calRows} />
        </ChartCard>
        <ChartCard
          title="Risk–coverage curve"
          description="Error rate when only the most confident predictions are kept (lower curve is better)."
          isEmpty={!rcSeries.length}
          emptyDescription="No risk-coverage points uploaded."
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EEF2F6" />
                <XAxis type="number" dataKey="coverage" domain={[0, 1]} tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} label={{ value: "Coverage", position: "insideBottomRight", offset: -2, fontSize: 11, fill: "#64748B" }} />
                <YAxis type="number" domain={[0, "auto"]} tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} width={52} />
                <Tooltip content={<TooltipCard labelFormatter={(v) => `Coverage ${v}`} />} />
                <Legend content={<LegendRow />} />
                {rcSeries.map((x) => (
                  <Line
                    key={x.experiment.id}
                    data={[...x.m.uncertainty.risk_coverage].sort((a, b) => a.coverage - b.coverage)}
                    dataKey="risk"
                    name={x.experiment.name}
                    stroke={colorOf[x.experiment.id]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    type="linear"
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
        <ChartCard
          title="Confusion matrix"
          description="Rows are true labels, columns are predictions."
          isEmpty={!matrix}
          emptyDescription="No confusion matrix uploaded."
          action={
            withMatrix.length > 1 ? (
              <NativeSelect aria-label="Experiment" value={matrix?.experiment.id} onChange={(e) => setMatrixId(e.target.value)} className="h-8 w-48 text-[13px]">
                {withMatrix.map((x) => (
                  <option key={x.experiment.id} value={x.experiment.id}>
                    {x.experiment.name}
                  </option>
                ))}
              </NativeSelect>
            ) : null
          }
        >
          {matrix && <ConfusionMatrix labels={matrix.m.classification.labels} matrix={matrix.m.classification.confusion_matrix} />}
        </ChartCard>
        <ChartCard title="Efficiency" description="Inference latency and memory." isEmpty={!effRows.length} emptyDescription="No efficiency metrics uploaded.">
          <MetricTable columns={["Experiment", "Latency (ms)", "Memory (MB)", "Hardware"]} rows={effRows} />
        </ChartCard>
        <ChartCard
          title="Outcome prediction: ROC-AUC and PR-AUC"
          description="Shown only for results marked as genuine outcome-labelled data."
          isEmpty={!outcomeRows.length}
          emptyTitle="Not available"
          emptyDescription="Simulated or annotated conversations cannot establish real conversion-prediction performance. These metrics appear only for real outcome-labelled data."
        >
          <MetricTable columns={["Experiment", "ROC-AUC", "PR-AUC"]} rows={outcomeRows} />
        </ChartCard>
      </div>

      <div className="rounded-xl border bg-white">
        <div className="border-b px-5 py-3">
          <h4 className="text-sm font-semibold">Uploaded results</h4>
        </div>
        <ul className="divide-y">
          {results.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {r.experiment.name}
                  {r.metrics?.model_version && <code className="rounded bg-subtle px-1.5 py-0.5 text-xs font-normal">{r.metrics.model_version}</code>}
                  {r.isRealOutcomeData ? <Badge tone="green">Real outcome data</Badge> : <Badge tone="slate">No outcome labels</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">{r.datasetDescription}</p>
                {r.notes && <p className="text-xs text-slate-600">{r.notes}</p>}
                <p className="text-xs text-muted-foreground">
                  Uploaded {formatDateTime(r.createdAt)}
                  {r.uploadedByName ? ` by ${r.uploadedByName}` : ""}
                </p>
              </div>
              {isAdmin && (
                <Button variant="ghost" size="icon-sm" aria-label={`Delete result for ${r.experiment.name}`} onClick={() => setDeleting(r)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Charts compare the latest uploaded result for each experiment. Results are only as good as the dataset and protocol described with them.
      </p>
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this result?"
        description="It is removed from the dashboard. Upload the file again to restore it."
        confirmLabel="Delete"
        onConfirm={() => remove(deleting)}
      />
    </div>
  );
}
