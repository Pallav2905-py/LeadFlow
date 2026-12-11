"use client";

import { useRouter } from "next/navigation";
import { Check, Minus } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AnalysisStatusBadge, OutcomeBadge, TranscriptStatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatDateTime, formatDuration } from "@/lib/format";
import { CALL_LANGUAGES, formatCallId, labelOf } from "@/constants";

const TH = "sticky top-0 z-10 h-10 bg-background text-xs font-medium text-muted-foreground";

function YesNo({ yes, label }) {
  return yes ? (
    <span className="inline-flex items-center gap-1 text-[13px] text-green-700">
      <Check className="size-3.5" aria-hidden="true" /> {label}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
      <Minus className="size-3.5" aria-hidden="true" /> None
    </span>
  );
}

export function CallsTable({ calls }) {
  const router = useRouter();
  return (
    <Table className="min-w-[1000px]" containerClassName="max-h-[calc(100vh-290px)] min-h-[200px] overflow-auto">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={`${TH} pl-4`}>Call ID</TableHead>
          <TableHead className={TH}>Lead</TableHead>
          <TableHead className={TH}>Date & time</TableHead>
          <TableHead className={TH}>Duration</TableHead>
          <TableHead className={TH}>Language</TableHead>
          <TableHead className={TH}>Outcome</TableHead>
          <TableHead className={TH}>Recording</TableHead>
          <TableHead className={TH}>Transcript</TableHead>
          <TableHead className={`${TH} pr-4`}>AI analysis</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {calls.map((call) => (
          <TableRow key={call.id} className="h-[52px] cursor-pointer hover:bg-background" onClick={() => router.push(`/calls/${call.id}`)}>
            <TableCell className="pl-4">
              <a
                href={`/calls/${call.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  router.push(`/calls/${call.id}`);
                }}
                className="font-semibold text-foreground tabular-nums hover:text-primary focus-visible:underline focus-visible:outline-none"
              >
                {formatCallId(call.callNumber)}
              </a>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <UserAvatar name={call.lead.name} size="sm" />
                <div className="min-w-0">
                  <p className="max-w-[200px] truncate font-medium">{call.lead.name}</p>
                  <p className="max-w-[200px] truncate text-xs text-muted-foreground">{call.lead.company || "—"}</p>
                </div>
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground tabular-nums">{formatDateTime(call.callDate)}</TableCell>
            <TableCell className="text-muted-foreground tabular-nums">{formatDuration(call.durationSeconds)}</TableCell>
            <TableCell className="text-muted-foreground">{labelOf(CALL_LANGUAGES, call.language)}</TableCell>
            <TableCell>
              <OutcomeBadge outcome={call.outcome} />
            </TableCell>
            <TableCell>
              <YesNo yes={Boolean(call.recording)} label="Uploaded" />
            </TableCell>
            <TableCell>
              {call.transcript ? <YesNo yes label="Available" /> : <TranscriptStatusBadge status={call.transcriptStatus} />}
            </TableCell>
            <TableCell className="pr-4">
              <AnalysisStatusBadge status={call.analysisStatus} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
