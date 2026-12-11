"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/shared/form-field";
import { LeadCombobox } from "@/components/shared/lead-combobox";
import { useCurrentUser } from "@/components/layout/current-user";
import { useTeam } from "@/hooks/use-team";
import { apiFetch, applyFieldErrors } from "@/lib/client-api";
import { followUpSchema } from "@/lib/validation/follow-up";
import { formatDate, toDateTimeLocal } from "@/lib/format";
import { FOLLOW_UP_TYPES, PRIORITIES, formatCallId, toOptions } from "@/constants";

/** Tomorrow at 10:00 – a sensible default due time. */
function defaultDue() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d;
}

function defaults({ followUp, lead, prefill, currentUser }) {
  if (followUp) {
    return {
      leadId: followUp.leadId ?? followUp.lead?.id ?? "",
      assignedToId: followUp.assignedToId ?? "",
      dueAt: toDateTimeLocal(followUp.dueAt),
      type: followUp.type,
      priority: followUp.priority,
      notes: followUp.notes ?? "",
      callId: followUp.callId ?? "",
    };
  }
  return {
    leadId: lead?.id ?? "",
    assignedToId: currentUser?.id ?? "",
    dueAt: toDateTimeLocal(prefill?.dueAt ?? defaultDue()),
    type: prefill?.type ?? "CALL",
    priority: prefill?.priority ?? "MEDIUM",
    notes: prefill?.notes ?? "",
    callId: prefill?.callId ?? "",
  };
}

/**
 * Create or edit a follow-up. `prefill` comes from an AI suggested next action;
 * nothing is saved until the user clicks the button.
 */
export function FollowUpFormDialog({ open, onOpenChange, followUp, lead, prefill, onSaved }) {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const { users } = useTeam(open);
  const [calls, setCalls] = useState([]);
  const isEdit = Boolean(followUp?.id);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(followUpSchema), defaultValues: defaults({ followUp, lead, prefill, currentUser }) });

  useEffect(() => {
    if (open) reset(defaults({ followUp, lead, prefill, currentUser }));
  }, [open, followUp, lead, prefill, currentUser, reset]);

  const leadId = useWatch({ control, name: "leadId" });
  useEffect(() => {
    if (!open || !leadId) return;
    let cancelled = false;
    apiFetch(`/api/calls?leadId=${leadId}&pageSize=50`)
      .then((data) => !cancelled && setCalls(data.items))
      .catch(() => !cancelled && setCalls([]));
    return () => {
      cancelled = true;
    };
  }, [open, leadId]);

  async function onSubmit(values) {
    try {
      const result = isEdit
        ? await apiFetch(`/api/follow-ups/${followUp.id}`, { method: "PUT", body: values })
        : await apiFetch("/api/follow-ups", { method: "POST", body: values });
      toast.success(isEdit ? "Follow-up updated" : "Follow-up scheduled");
      onOpenChange(false);
      onSaved?.(result.followUp);
      router.refresh();
    } catch (error) {
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
    }
  }

  const assignable = currentUser?.role === "ADMIN" ? users : users.filter((u) => u.id === currentUser?.id);
  const initialLead = followUp?.lead ?? lead;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit follow-up" : "New follow-up"}</DialogTitle>
          <DialogDescription>Schedule the next touchpoint with this lead.</DialogDescription>
        </DialogHeader>

        {prefill?.fromAi && (
          <p className="flex items-start gap-2 rounded-lg bg-ai-soft px-3 py-2 text-xs text-indigo-800 ring-1 ring-indigo-100">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            Pre-filled from the AI suggested next action. Review the details before saving.
          </p>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Lead" htmlFor="fu-lead" required error={errors.leadId?.message} className="sm:col-span-2">
            <Controller
              control={control}
              name="leadId"
              render={({ field }) => (
                <LeadCombobox
                  id="fu-lead"
                  value={field.value}
                  onChange={(id) => field.onChange(id)}
                  initialLead={initialLead}
                  disabled={isEdit || Boolean(lead?.id)}
                  invalid={!!errors.leadId}
                />
              )}
            />
          </FormField>
          <FormField label="Due date and time" htmlFor="fu-due" required error={errors.dueAt?.message}>
            <Input id="fu-due" type="datetime-local" aria-invalid={!!errors.dueAt} {...register("dueAt")} />
          </FormField>
          <FormField label="Assigned rep" htmlFor="fu-assignee" error={errors.assignedToId?.message}>
            <NativeSelect id="fu-assignee" {...register("assignedToId")}>
              {assignable.length === 0 && currentUser && <option value={currentUser.id}>{currentUser.name}</option>}
              {assignable.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                  {u.id === currentUser?.id ? " (you)" : ""}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Type" htmlFor="fu-type">
            <NativeSelect id="fu-type" {...register("type")}>
              {toOptions(FOLLOW_UP_TYPES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Priority" htmlFor="fu-priority">
            <NativeSelect id="fu-priority" {...register("priority")}>
              {toOptions(PRIORITIES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Linked call (optional)" htmlFor="fu-call" className="sm:col-span-2" error={errors.callId?.message}>
            <NativeSelect id="fu-call" {...register("callId")} disabled={!leadId}>
              <option value="">No linked call</option>
              {calls.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCallId(c.callNumber)} · {formatDate(c.callDate)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Notes" htmlFor="fu-notes" error={errors.notes?.message} className="sm:col-span-2">
            <Textarea id="fu-notes" rows={3} {...register("notes")} />
          </FormField>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {isEdit ? "Save changes" : "Schedule follow-up"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
