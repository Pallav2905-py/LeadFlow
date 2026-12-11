"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/shared/form-field";
import { Badge, ExperimentStatusBadge } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/client-api";
import { formatDate } from "@/lib/format";
import { EXPERIMENT_KINDS, EXPERIMENT_STATUSES, labelOf, toOptions } from "@/constants";

/** Experiment plan; statuses are stored in the database and edited by admins. */
export function ExperimentsTable({ experiments, resultCounts, isAdmin }) {
  const router = useRouter();
  const [busy, setBusy] = useState(null);

  async function change(experiment, status) {
    setBusy(experiment.id);
    try {
      await apiFetch(`/api/research/experiments/${experiment.id}`, { method: "PATCH", body: { status } });
      toast.success(`${experiment.name}: ${labelOf(EXPERIMENT_STATUSES, status)}`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-white">
      <Table className="min-w-[760px]" containerClassName="overflow-x-auto">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4 text-xs">Experiment</TableHead>
            <TableHead className="text-xs">Type</TableHead>
            <TableHead className="text-xs">Key (for results files)</TableHead>
            <TableHead className="text-xs">Results</TableHead>
            <TableHead className="pr-4 text-xs">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {experiments.map((e) => (
            <TableRow key={e.id}>
              <TableCell className="max-w-[340px] pl-4 whitespace-normal">
                <p className="text-sm font-medium">{e.name}</p>
                <p className="text-xs text-muted-foreground">{e.description}</p>
              </TableCell>
              <TableCell>
                <Badge tone={EXPERIMENT_KINDS[e.kind]?.tone}>{labelOf(EXPERIMENT_KINDS, e.kind)}</Badge>
              </TableCell>
              <TableCell>
                <code className="rounded bg-subtle px-1.5 py-0.5 text-xs">{e.key}</code>
              </TableCell>
              <TableCell className="text-[13px] tabular-nums">{resultCounts[e.id] ?? 0}</TableCell>
              <TableCell className="pr-4">
                {isAdmin ? (
                  <div className="flex items-center gap-2">
                    <NativeSelect
                      aria-label={`Status of ${e.name}`}
                      value={e.status}
                      disabled={busy === e.id}
                      onChange={(ev) => change(e, ev.target.value)}
                      className="h-8 w-32 text-[13px]"
                    >
                      {toOptions(EXPERIMENT_STATUSES).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                    {busy === e.id && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                  </div>
                ) : (
                  <ExperimentStatusBadge status={e.status} />
                )}
                <p className="mt-1 text-[11px] text-muted-foreground">Updated {formatDate(e.updatedAt)}</p>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
