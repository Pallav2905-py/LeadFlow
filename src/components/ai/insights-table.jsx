"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge, ReadinessBadge } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/format";
import { formatCallId } from "@/constants";

const TH = "sticky top-0 z-10 h-10 bg-background text-xs font-medium text-muted-foreground";

/** Latest analysis per call. Rows open the full analysis. */
export function InsightsTable({ rows }) {
  const router = useRouter();
  return (
    <Table className="min-w-[960px]" containerClassName="max-h-[calc(100vh-330px)] min-h-[200px] overflow-auto">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={`${TH} pl-4`}>Lead</TableHead>
          <TableHead className={TH}>Call</TableHead>
          <TableHead className={TH}>Intent</TableHead>
          <TableHead className={TH}>Readiness</TableHead>
          <TableHead className={TH}>Main open objection</TableHead>
          <TableHead className={TH}>Rep</TableHead>
          <TableHead className={`${TH} pr-4`}>Analyzed</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} className="h-[56px] cursor-pointer hover:bg-background" onClick={() => router.push(`/ai-insights/${row.callId}`)}>
            <TableCell className="pl-4">
              <Link
                href={`/ai-insights/${row.callId}`}
                onClick={(e) => e.stopPropagation()}
                className="font-medium text-foreground hover:text-primary focus-visible:underline focus-visible:outline-none"
              >
                {row.lead.name}
              </Link>
              {row.lead.company && <p className="text-xs text-muted-foreground">{row.lead.company}</p>}
            </TableCell>
            <TableCell className="text-[13px] tabular-nums">
              {formatCallId(row.callNumber)}
              <p className="text-xs text-muted-foreground">{formatDate(row.callDate)}</p>
            </TableCell>
            <TableCell>
              <Badge tone="indigo">{row.intent ?? "Unclear"}</Badge>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <ReadinessBadge readiness={row.readiness} />
                {row.score != null && <span className="text-[13px] text-muted-foreground tabular-nums">{row.score}</span>}
                {row.needsReview && (
                  <span title="Human review recommended" className="text-amber-600">
                    <AlertTriangle className="size-4" aria-label="Needs review" />
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell className="max-w-[260px]">
              {row.topObjection ? (
                <div className="flex items-center gap-2">
                  <Badge tone={row.topObjection.resolved ? "green" : "amber"} className="capitalize">
                    {row.topObjection.type}
                  </Badge>
                  <span className="truncate text-[13px] text-slate-600" title={row.topObjection.detail}>
                    {row.topObjection.detail}
                  </span>
                </div>
              ) : (
                <span className="text-[13px] text-muted-foreground">None</span>
              )}
            </TableCell>
            <TableCell className="text-[13px] text-slate-600">{row.rep ?? "—"}</TableCell>
            <TableCell className="pr-4 text-[13px] text-muted-foreground">{formatDate(row.createdAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
