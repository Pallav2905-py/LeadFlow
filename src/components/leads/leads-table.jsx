"use client";

import { RelativeTime } from "@/components/shared/relative-time";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Eye,
  MoreHorizontal,
  Pencil,
  PhoneCall,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LeadStatusBadge, ReadinessBadge } from "@/components/shared/status-badge";
import { SortHeader } from "@/components/shared/sort-header";
import { UserAvatar } from "@/components/shared/user-avatar";
import { NativeSelect } from "@/components/shared/form-field";
import { useQuickActions } from "@/components/layout/quick-actions";
import { useCurrentUser } from "@/components/layout/current-user";
import { apiFetch } from "@/lib/client-api";
import { formatDate } from "@/lib/format";
import { LEAD_SOURCES, LEAD_STATUSES, labelOf, toOptions } from "@/constants";

/** Shared table head cell style (12px medium muted, sticky). */
const TH = "sticky top-0 z-10 h-10 bg-background text-xs font-medium text-muted-foreground";

export function LeadsTable({ leads, sort, dir, team }) {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const isAdmin = currentUser?.role === "ADMIN";
  const { openEditLead, openLogCall, openFollowUp } = useQuickActions();
  const [selected, setSelected] = useState(new Set());
  const [confirm, setConfirm] = useState(null); // { type: "single", lead } | { type: "bulk" }
  const [bulkBusy, setBulkBusy] = useState(false);

  const allSelected = leads.length > 0 && leads.every((l) => selected.has(l.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(leads.map((l) => l.id)));
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function changeStatus(lead, status) {
    try {
      await apiFetch(`/api/leads/${lead.id}`, { method: "PATCH", body: { status } });
      toast.success(`${lead.name} → ${labelOf(LEAD_STATUSES, status)}`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function editLead(lead) {
    try {
      const { lead: full } = await apiFetch(`/api/leads/${lead.id}`);
      openEditLead(full);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function deleteLead(lead) {
    try {
      await apiFetch(`/api/leads/${lead.id}`, { method: "DELETE" });
      toast.success(`Lead “${lead.name}” deleted`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  async function bulk(body, message) {
    setBulkBusy(true);
    try {
      const result = await apiFetch("/api/leads/bulk", { method: "POST", body: { ...body, ids: [...selected] } });
      toast.success(message(result.count));
      setSelected(new Set());
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    } finally {
      setBulkBusy(false);
    }
  }

  const canDelete = (lead) => isAdmin || lead.assignedToId === currentUser?.id;
  const assignOptions = isAdmin ? team : team.filter((u) => u.id === currentUser?.id);

  return (
    <>
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-primary-soft/60 px-4 py-2.5 text-[13px]">
          <span className="font-medium text-foreground tabular-nums">{selected.size} selected</span>
          <NativeSelect
            aria-label="Assign selected leads to"
            className="h-8 w-auto text-[13px]"
            value=""
            disabled={bulkBusy}
            onChange={(e) => {
              const value = e.target.value;
              if (!value) return;
              bulk({ action: "assign", assignedToId: value === "none" ? null : value }, (n) => `${n} lead(s) reassigned`).catch(() => {});
            }}
          >
            <option value="">Assign to…</option>
            <option value="none">Unassigned</option>
            {assignOptions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Change status of selected leads"
            className="h-8 w-auto text-[13px]"
            value=""
            disabled={bulkBusy}
            onChange={(e) => {
              const status = e.target.value;
              if (!status) return;
              bulk({ action: "status", status }, (n) => `${n} lead(s) moved to ${labelOf(LEAD_STATUSES, status)}`).catch(() => {});
            }}
          >
            <option value="">Change status…</option>
            {toOptions(LEAD_STATUSES).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
          {isAdmin && (
            <Button size="sm" variant="secondary" className="text-red-600" disabled={bulkBusy} onClick={() => setConfirm({ type: "bulk" })}>
              <Trash2 /> Delete
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            <X /> Clear selection
          </Button>
        </div>
      )}

      <Table className="min-w-[1080px]" containerClassName="max-h-[calc(100vh-290px)] min-h-[200px] overflow-auto">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={`${TH} w-10 pl-4`}>
              <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Select all leads on this page" />
            </TableHead>
            <TableHead className={TH}>
              <SortHeader field="name" label="Lead" currentSort={sort} currentDir={dir} />
            </TableHead>
            <TableHead className={TH}>Email</TableHead>
            <TableHead className={TH}>Phone</TableHead>
            <TableHead className={TH}>Source</TableHead>
            <TableHead className={TH}>Assigned rep</TableHead>
            <TableHead className={TH}>Status</TableHead>
            <TableHead className={TH}>
              <SortHeader field="readiness" label="Readiness" currentSort={sort} currentDir={dir} />
            </TableHead>
            <TableHead className={TH}>
              <SortHeader field="lastContactedAt" label="Last contacted" currentSort={sort} currentDir={dir} />
            </TableHead>
            <TableHead className={TH}>
              <SortHeader field="createdAt" label="Created" currentSort={sort} currentDir={dir} />
            </TableHead>
            <TableHead className={`${TH} w-12 pr-4 text-right`}>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow
              key={lead.id}
              data-state={selected.has(lead.id) ? "selected" : undefined}
              className="h-[52px] cursor-pointer hover:bg-background data-[state=selected]:bg-primary-soft/40"
              onClick={() => router.push(`/leads/${lead.id}`)}
            >
              <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                <Checkbox checked={selected.has(lead.id)} onCheckedChange={() => toggle(lead.id)} aria-label={`Select ${lead.name}`} />
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={lead.name} size="sm" />
                  <div className="min-w-0">
                    <a
                      href={`/leads/${lead.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        router.push(`/leads/${lead.id}`);
                      }}
                      className="block max-w-[220px] truncate font-medium text-foreground hover:text-primary focus-visible:underline focus-visible:outline-none"
                    >
                      {lead.name}
                    </a>
                    <p className="max-w-[220px] truncate text-xs text-muted-foreground">{lead.company || "—"}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="max-w-[200px] truncate text-muted-foreground">{lead.email || "—"}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums">{lead.phone || "—"}</TableCell>
              <TableCell className="text-muted-foreground">{labelOf(LEAD_SOURCES, lead.source)}</TableCell>
              <TableCell>
                {lead.assignedTo ? (
                  <span className="flex items-center gap-2">
                    <UserAvatar name={lead.assignedTo.name} size="xs" />
                    <span className="truncate">{lead.assignedTo.name}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Unassigned</span>
                )}
              </TableCell>
              <TableCell>
                <LeadStatusBadge status={lead.status} />
              </TableCell>
              <TableCell>
                <ReadinessBadge readiness={lead.latestReadiness} />
              </TableCell>
              <TableCell className="text-muted-foreground" title={lead.lastContactedAt ? formatDate(lead.lastContactedAt) : undefined}>
                {lead.lastContactedAt ? <RelativeTime value={lead.lastContactedAt} /> : "Never"}
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">{formatDate(lead.createdAt)}</TableCell>
              <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${lead.name}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onSelect={() => router.push(`/leads/${lead.id}`)}>
                      <Eye /> View lead
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => editLead(lead)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <RefreshCw /> Change status
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        <DropdownMenuRadioGroup value={lead.status} onValueChange={(status) => changeStatus(lead, status)}>
                          {toOptions(LEAD_STATUSES).map((o) => (
                            <DropdownMenuRadioItem key={o.value} value={o.value}>
                              {o.label}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <DropdownMenuItem onSelect={() => openLogCall({ id: lead.id, name: lead.name, company: lead.company })}>
                      <PhoneCall /> Log call
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openFollowUp({ lead: { id: lead.id, name: lead.name, company: lead.company } })}>
                      <CalendarPlus /> Schedule follow-up
                    </DropdownMenuItem>
                    {!lead.assignedToId && !isAdmin && (
                      <DropdownMenuItem
                        onSelect={() => {
                          apiFetch("/api/leads/bulk", { method: "POST", body: { action: "assign", ids: [lead.id], assignedToId: currentUser.id } })
                            .then(() => {
                              toast.success(`${lead.name} assigned to you`);
                              router.refresh();
                            })
                            .catch((error) => toast.error(error.message));
                        }}
                      >
                        <UserCheck /> Assign to me
                      </DropdownMenuItem>
                    )}
                    {canDelete(lead) && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setConfirm({ type: "single", lead })}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.type === "single" ? `Delete lead “${confirm.lead.name}”?` : `Delete ${selected.size} selected lead(s)?`}
        description="This also deletes their calls, recordings, transcripts, analyses and follow-ups. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() =>
          confirm?.type === "single"
            ? deleteLead(confirm.lead)
            : bulk({ action: "delete" }, (n) => `${n} lead(s) deleted`)
        }
      />
    </>
  );
}
