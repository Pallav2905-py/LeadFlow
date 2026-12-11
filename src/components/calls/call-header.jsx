"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { AnalysisStatusBadge, OutcomeBadge, TranscriptStatusBadge } from "@/components/shared/status-badge";
import { SetBreadcrumbs } from "@/components/layout/breadcrumbs";
import { useQuickActions } from "@/components/layout/quick-actions";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";

export function CallHeader({ call, canDelete }) {
  const router = useRouter();
  const { openEditCall } = useQuickActions();
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function remove() {
    try {
      await apiFetch(`/api/calls/${call.id}`, { method: "DELETE" });
      toast.success(`${call.displayId} deleted`);
      router.push(`/leads/${call.leadId}?tab=calls`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <SetBreadcrumbs items={[{ label: "Calls", href: "/calls" }, { label: call.displayId }]} />
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          {call.displayId}
          <span className="font-normal text-muted-foreground"> · </span>
          <Link href={`/leads/${call.lead.id}`} className="hover:underline">
            {call.lead.name}
          </Link>
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{formatDateTime(call.callDate)}</span>
          {call.lead.company && (
            <>
              <span aria-hidden="true">·</span>
              <span>{call.lead.company}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <OutcomeBadge outcome={call.outcome} />
          <span className="inline-flex items-center gap-1">
            Transcript <TranscriptStatusBadge status={call.transcriptStatus} />
          </span>
          <span className="inline-flex items-center gap-1">
            Analysis <AnalysisStatusBadge status={call.analysisStatus} />
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={() => openEditCall(call)}>
          <Pencil /> Edit call
        </Button>
        {canDelete && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="More call actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/leads/${call.lead.id}`}>Open lead</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2 /> Delete call
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${call.displayId}?`}
        description="This deletes the call with its recording, transcript and AI analyses. This cannot be undone."
        confirmLabel="Delete call"
        onConfirm={remove}
      />
    </div>
  );
}
