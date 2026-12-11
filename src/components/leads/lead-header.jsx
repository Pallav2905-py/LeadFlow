"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, CalendarPlus, ChevronDown, MoreHorizontal, Pencil, PhoneCall, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LeadStatusBadge, ReadinessBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { SetBreadcrumbs } from "@/components/layout/breadcrumbs";
import { useQuickActions } from "@/components/layout/quick-actions";
import { apiFetch } from "@/lib/client-api";
import { LEAD_STATUSES, labelOf, toOptions } from "@/constants";

/** Inline status changer: the status badge opens a menu of statuses. */
export function LeadStatusChanger({ lead }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function change(status) {
    if (status === lead.status) return;
    setBusy(true);
    try {
      await apiFetch(`/api/leads/${lead.id}`, { method: "PATCH", body: { status } });
      toast.success(`Status changed to ${labelOf(LEAD_STATUSES, status)}`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={busy}
        className="inline-flex items-center gap-1 rounded-full focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        aria-label={`Status: ${labelOf(LEAD_STATUSES, lead.status)}. Change status`}
      >
        <LeadStatusBadge status={lead.status} />
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Change status</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={lead.status} onValueChange={change}>
          {toOptions(LEAD_STATUSES).map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LeadHeader({ lead, canDelete }) {
  const router = useRouter();
  const { openEditLead, openLogCall, openFollowUp } = useQuickActions();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const leadRef = { id: lead.id, name: lead.name, company: lead.company };

  async function remove() {
    try {
      await apiFetch(`/api/leads/${lead.id}`, { method: "DELETE" });
      toast.success(`Lead “${lead.name}” deleted`);
      router.push("/leads");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <SetBreadcrumbs items={[{ label: "Leads", href: "/leads" }, { label: lead.name }]} />
      <div className="flex min-w-0 items-center gap-4">
        <UserAvatar name={lead.name} size="lg" />
        <div className="min-w-0 space-y-1.5">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{lead.name}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {lead.company && <span className="truncate">{lead.company}</span>}
            {lead.company && <span aria-hidden="true">·</span>}
            <LeadStatusChanger lead={lead} />
            <ReadinessBadge readiness={lead.latestReadiness} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => openLogCall(leadRef)}>
          <PhoneCall /> Log call
        </Button>
        <Button variant="secondary" onClick={() => openFollowUp({ lead: leadRef })}>
          <CalendarPlus /> Schedule follow-up
        </Button>
        <Button variant="ai" asChild>
          <Link href={`/assistant?leadId=${lead.id}`}>
            <Bot /> Ask AI assistant
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="icon" aria-label="More lead actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => openEditLead(lead)}>
              <Pencil /> Edit lead
            </DropdownMenuItem>
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete lead
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete lead “${lead.name}”?`}
        description="This also deletes its calls, recordings, transcripts, analyses and follow-ups. This cannot be undone."
        confirmLabel="Delete lead"
        onConfirm={remove}
      />
    </div>
  );
}
