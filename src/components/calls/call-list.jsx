import Link from "next/link";
import { ChevronRight, FileAudio, FileText } from "lucide-react";
import { AnalysisStatusBadge, OutcomeBadge } from "@/components/shared/status-badge";
import { formatDateTime, formatDuration } from "@/lib/format";
import { CALL_LANGUAGES, formatCallId, labelOf } from "@/constants";

/** Compact list of calls (used on the lead page). */
export function CallList({ calls }) {
  return (
    <ul className="divide-y rounded-lg border">
      {calls.map((call) => (
        <li key={call.id}>
          <Link href={`/calls/${call.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold tabular-nums">{formatCallId(call.callNumber)}</span>
                <OutcomeBadge outcome={call.outcome} />
                <AnalysisStatusBadge status={call.analysisStatus} />
              </div>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span>{formatDateTime(call.callDate)}</span>
                <span>{formatDuration(call.durationSeconds)}</span>
                <span>{labelOf(CALL_LANGUAGES, call.language)}</span>
                <span className="flex items-center gap-1">
                  <FileAudio className="size-3.5" aria-hidden="true" />
                  {call.recording ? "Recording" : "No recording"}
                </span>
                <span className="flex items-center gap-1">
                  <FileText className="size-3.5" aria-hidden="true" />
                  {call.transcript ? "Transcript" : "No transcript"}
                </span>
              </p>
            </div>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
