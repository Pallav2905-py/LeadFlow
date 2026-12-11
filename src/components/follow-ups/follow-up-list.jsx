"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Phone,
  RotateCcw,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge, PriorityBadge } from "@/components/shared/status-badge";
import { useQuickActions } from "@/components/layout/quick-actions";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime, formatDueDate } from "@/lib/format";
import { FOLLOW_UP_TYPES, formatCallId, labelOf } from "@/constants";
import { cn } from "@/lib/utils";

const TYPE_ICONS = { CALL: Phone, EMAIL: Mail, MEETING: Users, WHATSAPP: MessageCircle, OTHER: CalendarClock };

/** Shared actions for a follow-up: complete (with note), reopen, edit, delete. */
export function useFollowUpActions(onChanged) {
  const router = useRouter();
  const refresh = () => {
    onChanged?.();
    router.refresh();
  };

  async function complete(followUp, completionNote = "") {
    try {
      await apiFetch(`/api/follow-ups/${followUp.id}`, { method: "PATCH", body: { action: "complete", completionNote } });
      toast.success("Follow-up marked as done");
      refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }
  async function reopen(followUp) {
    try {
      await apiFetch(`/api/follow-ups/${followUp.id}`, { method: "PATCH", body: { action: "reopen" } });
      toast.success("Follow-up reopened");
      refresh();
    } catch (error) {
      toast.error(error.message);
    }
  }
  async function remove(followUp) {
    try {
      await apiFetch(`/api/follow-ups/${followUp.id}`, { method: "DELETE" });
      toast.success("Follow-up deleted");
      refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }
  return { complete, reopen, remove };
}

/** Dialog asking for an optional outcome note before completing. */
export function CompleteFollowUpDialog({ followUp, onOpenChange, onComplete }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={Boolean(followUp)}
      onOpenChange={(open) => {
        if (!open) setNote("");
        onOpenChange(open);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark follow-up as done</DialogTitle>
          <DialogDescription>
            {followUp ? `${labelOf(FOLLOW_UP_TYPES, followUp.type)} with ${followUp.lead?.name ?? "this lead"}` : ""}
          </DialogDescription>
        </DialogHeader>
        <label htmlFor="completion-note" className="text-[13px] font-medium">
          Outcome note (optional)
        </label>
        <Textarea id="completion-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="What happened?" />
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onComplete(followUp, note);
                setNote("");
                onOpenChange(false);
              } catch {
                // toast already shown
              } finally {
                setBusy(false);
              }
            }}
          >
            <Check /> Mark done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One follow-up row. */
export function FollowUpItem({ followUp, showLead = true, onComplete, onReopen, onEdit, onDelete, compact = false }) {
  const Icon = TYPE_ICONS[followUp.type] ?? CalendarClock;
  const done = followUp.status === "COMPLETED";
  const overdue = !done && new Date(followUp.dueAt) < new Date();

  return (
    <div className={cn("flex items-start gap-3", compact ? "py-2.5" : "px-4 py-3")}>
      <span
        className={cn(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
          done ? "bg-green-50 text-green-600" : overdue ? "bg-red-50 text-red-600" : "bg-primary-soft text-primary"
        )}
        aria-hidden="true"
      >
        {done ? <Check className="size-4" /> : <Icon className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {showLead && followUp.lead && (
            <Link href={`/leads/${followUp.lead.id}`} className="truncate text-sm font-medium hover:text-primary">
              {followUp.lead.name}
            </Link>
          )}
          <span className={cn("text-sm", showLead ? "text-muted-foreground" : "font-medium")}>{labelOf(FOLLOW_UP_TYPES, followUp.type)}</span>
          <PriorityBadge priority={followUp.priority} />
          {overdue && <Badge tone="red">Overdue</Badge>}
        </div>
        <p className={cn("mt-0.5 text-xs tabular-nums", overdue ? "font-medium text-red-600" : "text-muted-foreground")}>
          {done ? `Completed ${formatDateTime(followUp.completedAt)}` : `Due ${formatDueDate(followUp.dueAt)}`}
          {followUp.assignedTo && <span className="text-muted-foreground"> · {followUp.assignedTo.name}</span>}
          {followUp.call && (
            <>
              {" · "}
              <Link href={`/calls/${followUp.call.id}`} className="text-muted-foreground hover:text-primary">
                {formatCallId(followUp.call.callNumber)}
              </Link>
            </>
          )}
        </p>
        {followUp.notes && !compact && <p className="mt-1 line-clamp-2 text-[13px] text-slate-600">{followUp.notes}</p>}
        {done && followUp.completionNote && !compact && (
          <p className="mt-1 text-[13px] text-slate-600">
            <span className="font-medium">Outcome:</span> {followUp.completionNote}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {!done && onComplete && (
          <Button size="sm" variant="secondary" onClick={() => onComplete(followUp)}>
            <Check /> Mark done
          </Button>
        )}
        {(onEdit || onDelete || onReopen) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Follow-up actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {done && onReopen && (
                <DropdownMenuItem onSelect={() => onReopen(followUp)}>
                  <RotateCcw /> Reopen
                </DropdownMenuItem>
              )}
              {!done && onEdit && (
                <DropdownMenuItem onSelect={() => onEdit(followUp)}>
                  <Pencil /> Edit
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(followUp)}>
                    <Trash2 /> Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}

/** A list of follow-ups with all actions wired up. */
export function FollowUpList({ followUps, showLead = true, className, compact = false, onChanged }) {
  const { openFollowUp } = useQuickActions();
  const { complete, reopen, remove } = useFollowUpActions(onChanged);
  const [completing, setCompleting] = useState(null);
  const [deleting, setDeleting] = useState(null);

  return (
    <>
      <div className={cn("divide-y", className)}>
        {followUps.map((f) => (
          <FollowUpItem
            key={f.id}
            followUp={f}
            showLead={showLead}
            compact={compact}
            onComplete={setCompleting}
            onReopen={reopen}
            onEdit={(followUp) => openFollowUp({ followUp })}
            onDelete={setDeleting}
          />
        ))}
      </div>
      <CompleteFollowUpDialog followUp={completing} onOpenChange={(open) => !open && setCompleting(null)} onComplete={complete} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this follow-up?"
        description="It will be removed from the follow-up list and reminders."
        confirmLabel="Delete"
        onConfirm={() => remove(deleting)}
      />
    </>
  );
}
