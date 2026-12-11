"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/shared/form-field";
import { useCurrentUser } from "@/components/layout/current-user";
import { useTeam } from "@/hooks/use-team";
import { apiFetch, applyFieldErrors } from "@/lib/client-api";
import { leadSchema } from "@/lib/validation/lead";
import { LEAD_SOURCES, LEAD_STATUSES, toOptions } from "@/constants";

const EMPTY = {
  name: "",
  email: "",
  phone: "",
  company: "",
  productInterest: "",
  source: "",
  location: "",
  notes: "",
  assignedToId: "",
  status: "NEW",
};

function toFormValues(lead, currentUser) {
  if (!lead) return { ...EMPTY, assignedToId: currentUser?.role === "SALES_REP" ? currentUser.id : "" };
  return {
    name: lead.name ?? "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    company: lead.company ?? "",
    productInterest: lead.productInterest ?? "",
    source: lead.source ?? "",
    location: lead.location ?? "",
    notes: lead.notes ?? "",
    assignedToId: lead.assignedToId ?? "",
    status: lead.status ?? "NEW",
  };
}

/**
 * Add / edit lead dialog. Warns about possible duplicates (same email or
 * phone) and lets the user save anyway.
 */
export function LeadFormDialog({ open, onOpenChange, lead, onSaved }) {
  const currentUser = useCurrentUser();
  const { users } = useTeam(open);
  const [duplicates, setDuplicates] = useState(null);
  const isEdit = Boolean(lead?.id);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(leadSchema), defaultValues: toFormValues(lead, currentUser) });

  useEffect(() => {
    if (open) {
      reset(toFormValues(lead, currentUser));
      // Clearing the duplicate warning whenever the dialog is reopened.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDuplicates(null);
    }
  }, [open, lead, currentUser, reset]);

  /** Warn before saving when the email/phone is new and matches another lead. */
  async function checkDuplicates(values) {
    const changed =
      !isEdit || (values.email ?? null) !== (lead.email ?? null) || (values.phone ?? null) !== (lead.phone ?? null);
    if (!changed || (!values.email && !values.phone)) return [];
    const params = new URLSearchParams({ email: values.email ?? "", phone: values.phone ?? "" });
    if (isEdit) params.set("excludeId", lead.id);
    const data = await apiFetch(`/api/leads/duplicates?${params}`);
    return data.duplicates;
  }

  async function save(values, confirmDuplicate = false) {
    try {
      if (!confirmDuplicate) {
        const found = await checkDuplicates(values);
        if (found.length) {
          setDuplicates({ list: found, values });
          return;
        }
      }
      const body = { ...values, confirmDuplicate };
      const result = isEdit
        ? await apiFetch(`/api/leads/${lead.id}`, { method: "PUT", body })
        : await apiFetch("/api/leads", { method: "POST", body });
      toast.success(isEdit ? "Lead updated" : `Lead “${result.lead.name}” added`);
      onOpenChange(false);
      onSaved?.(result.lead);
    } catch (error) {
      if (error.code === "CONFLICT" && error.details?.duplicates) {
        setDuplicates({ list: error.details.duplicates, values });
        return;
      }
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
    }
  }

  const assignable = currentUser?.role === "ADMIN" ? users : users.filter((u) => u.id === currentUser?.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit lead" : "Add lead"}</DialogTitle>
          <DialogDescription>
            {isEdit ? "Update the lead's details." : "Fields marked * are required. Add a phone number or an email address."}
          </DialogDescription>
        </DialogHeader>

        {duplicates && (
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-amber-900">
              <AlertTriangle className="size-4" /> Possible duplicate
            </p>
            <p className="mt-1 text-amber-900/80">A lead with the same email or phone already exists:</p>
            <ul className="mt-2 space-y-1">
              {duplicates.list.map((d) => (
                <li key={d.id} className="text-amber-900">
                  <Link href={`/leads/${d.id}`} className="font-medium underline" onClick={() => onOpenChange(false)}>
                    {d.name}
                  </Link>{" "}
                  <span className="text-amber-900/70">{[d.email, d.phone].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDuplicates(null)}>
                Go back and edit
              </Button>
              <Button size="sm" onClick={() => save(duplicates.values, true)}>
                Save anyway
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit((v) => save(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Full name" htmlFor="lead-name" required error={errors.name?.message} className="sm:col-span-2">
            <Input id="lead-name" aria-invalid={!!errors.name} {...register("name")} autoFocus />
          </FormField>
          <FormField label="Phone" htmlFor="lead-phone" required error={errors.phone?.message} hint="Indian numbers with or without +91.">
            <Input id="lead-phone" type="tel" placeholder="+91 98765 43210" aria-invalid={!!errors.phone} {...register("phone")} />
          </FormField>
          <FormField label="Email" htmlFor="lead-email" error={errors.email?.message}>
            <Input id="lead-email" type="email" placeholder="name@company.com" aria-invalid={!!errors.email} {...register("email")} />
          </FormField>
          <FormField label="Company" htmlFor="lead-company" error={errors.company?.message}>
            <Input id="lead-company" {...register("company")} />
          </FormField>
          <FormField label="Product / service interest" htmlFor="lead-interest" error={errors.productInterest?.message}>
            <Input id="lead-interest" {...register("productInterest")} />
          </FormField>
          <FormField label="Lead source" htmlFor="lead-source" required error={errors.source?.message}>
            <NativeSelect id="lead-source" aria-invalid={!!errors.source} {...register("source")}>
              <option value="">Choose a source</option>
              {toOptions(LEAD_SOURCES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Status" htmlFor="lead-status" required error={errors.status?.message}>
            <NativeSelect id="lead-status" {...register("status")}>
              {toOptions(LEAD_STATUSES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Location" htmlFor="lead-location" error={errors.location?.message}>
            <Input id="lead-location" placeholder="City" {...register("location")} />
          </FormField>
          <FormField label="Assigned rep" htmlFor="lead-assignee" error={errors.assignedToId?.message}>
            <NativeSelect id="lead-assignee" {...register("assignedToId")}>
              <option value="">Unassigned</option>
              {assignable.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Notes" htmlFor="lead-notes" error={errors.notes?.message} className="sm:col-span-2">
            <Textarea id="lead-notes" rows={3} {...register("notes")} />
          </FormField>

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {isEdit ? "Save changes" : "Add lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
