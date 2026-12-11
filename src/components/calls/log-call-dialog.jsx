"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/shared/form-field";
import { LeadCombobox } from "@/components/shared/lead-combobox";
import { RecordingDropzone } from "@/components/calls/recording-dropzone";
import { useCurrentUser } from "@/components/layout/current-user";
import { apiFetch, applyFieldErrors, uploadWithProgress } from "@/lib/client-api";
import { callSchema } from "@/lib/validation/call";
import { toDateTimeLocal, toMmSs } from "@/lib/format";
import { CALL_DIRECTIONS, CALL_LANGUAGES, CALL_OUTCOMES, formatCallId, toOptions } from "@/constants";

function defaults(lead, call) {
  if (call) {
    return {
      leadId: call.leadId,
      callDate: toDateTimeLocal(call.callDate),
      duration: call.durationSeconds != null ? toMmSs(call.durationSeconds) : "",
      direction: call.direction,
      language: call.language,
      outcome: call.outcome,
      notes: call.notes ?? "",
      participants: (call.participants ?? []).join(", "),
      consentObtained: call.consentObtained,
      consentNote: call.consentNote ?? "",
    };
  }
  return {
    leadId: lead?.id ?? "",
    callDate: toDateTimeLocal(new Date()),
    duration: "",
    direction: "OUTBOUND",
    language: "UNKNOWN",
    outcome: "",
    notes: "",
    participants: "",
    consentObtained: false,
    consentNote: "",
  };
}

/**
 * Log a call, optionally with a recording. Calls are logged manually –
 * LeadFlow does not place phone calls. If a recording is attached, the
 * consent checkbox is required (the server enforces this too).
 */
export function LogCallDialog({ open, onOpenChange, lead, call, onSaved, maxRecordingMb = 20 }) {
  const isEdit = Boolean(call?.id);
  const router = useRouter();
  const currentUser = useCurrentUser();
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [uploadError, setUploadError] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(callSchema), defaultValues: defaults(lead, call) });

  useEffect(() => {
    if (open) {
      reset(defaults(lead, call));
      // Reset the attachment state each time the dialog opens.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFile(null);
      setProgress(null);
      setUploadError(null);
    }
  }, [open, lead, call, reset]);

  const consent = useWatch({ control, name: "consentObtained" });

  async function markContacted(leadId) {
    try {
      await apiFetch(`/api/leads/${leadId}`, { method: "PATCH", body: { status: "CONTACTED" } });
      toast.success("Lead status changed to Contacted");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function onSubmit(values) {
    if (file && !values.consentObtained) {
      setError("consentObtained", { message: "Consent is required to attach a recording." });
      return;
    }
    if (isEdit) {
      try {
        await apiFetch(`/api/calls/${call.id}`, { method: "PUT", body: values });
        toast.success(`${formatCallId(call.callNumber)} updated`);
        onOpenChange(false);
        onSaved?.();
        router.refresh();
      } catch (error) {
        if (!applyFieldErrors(error, setError)) toast.error(error.message);
      }
      return;
    }
    let created;
    try {
      created = await apiFetch("/api/calls", { method: "POST", body: values });
    } catch (error) {
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
      return;
    }

    const callId = created.call.id;
    const displayId = formatCallId(created.call.callNumber);
    let transcription = null;
    if (file) {
      const form = new FormData();
      form.append("file", file);
      form.append("consentObtained", "true");
      form.append("consentNote", values.consentNote ?? "");
      form.append("durationSeconds", values.duration ?? "");
      try {
        setProgress(0);
        const result = await uploadWithProgress(`/api/calls/${callId}/recording`, form, setProgress);
        transcription = result?.transcription ?? null;
      } catch (error) {
        setProgress(null);
        toast.error(`${displayId} was saved, but the recording upload failed: ${error.message}`, {
          description: "You can upload it again from the call page.",
          action: { label: "Open call", onClick: () => router.push(`/calls/${callId}`) },
        });
        onOpenChange(false);
        router.refresh();
        return;
      }
    }

    toast.success(`${displayId} logged`, {
      description: file
        ? transcription === "STARTED"
          ? "Recording uploaded – it is being transcribed automatically."
          : "Recording uploaded. Automatic transcription is not configured."
        : undefined,
      action: { label: "Open call", onClick: () => router.push(`/calls/${callId}`) },
    });
    if (created.suggestContacted) {
      const leadId = values.leadId;
      toast("This lead is still marked as New.", {
        description: "Change its status to Contacted?",
        duration: 10000,
        action: { label: "Mark as Contacted", onClick: () => markContacted(leadId) },
      });
    }
    onOpenChange(false);
    onSaved?.(created.call);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${formatCallId(call.callNumber)}` : "Log call"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the call details. The recording is managed on the call page."
              : `Record the details of a call you made or received. ${currentUser?.name ?? "You"} will be added as the sales rep.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Lead" htmlFor="call-lead" required error={errors.leadId?.message} className="sm:col-span-2">
            <Controller
              control={control}
              name="leadId"
              render={({ field }) => (
                <LeadCombobox
                  id="call-lead"
                  value={field.value}
                  onChange={(id) => field.onChange(id)}
                  initialLead={call?.lead ?? lead}
                  invalid={!!errors.leadId}
                  disabled={Boolean(lead?.id) || isEdit}
                />
              )}
            />
          </FormField>
          <FormField label="Date and time" htmlFor="call-date" required error={errors.callDate?.message}>
            <Input id="call-date" type="datetime-local" aria-invalid={!!errors.callDate} {...register("callDate")} />
          </FormField>
          <FormField label="Duration (mm:ss)" htmlFor="call-duration" error={errors.duration?.message} hint="Filled from the recording if left empty.">
            <Input id="call-duration" placeholder="04:35" inputMode="numeric" aria-invalid={!!errors.duration} {...register("duration")} />
          </FormField>
          <FormField label="Direction" htmlFor="call-direction">
            <NativeSelect id="call-direction" {...register("direction")}>
              {toOptions(CALL_DIRECTIONS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Language" htmlFor="call-language" hint="If known.">
            <NativeSelect id="call-language" {...register("language")}>
              {toOptions(CALL_LANGUAGES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Outcome" htmlFor="call-outcome" required error={errors.outcome?.message} className="sm:col-span-2">
            <NativeSelect id="call-outcome" aria-invalid={!!errors.outcome} {...register("outcome")}>
              <option value="">Choose an outcome</option>
              {toOptions(CALL_OUTCOMES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Notes" htmlFor="call-notes" error={errors.notes?.message} className="sm:col-span-2">
            <Textarea id="call-notes" rows={3} placeholder="What was discussed? Any next steps?" {...register("notes")} />
          </FormField>
          <FormField
            label="Customer-side participants"
            htmlFor="call-participants"
            error={errors.participants?.message}
            hint="Optional. Separate names with commas."
            className="sm:col-span-2"
          >
            <Input id="call-participants" placeholder="e.g. Procurement head, Plant manager" {...register("participants")} />
          </FormField>

          <div className="space-y-3 rounded-lg border bg-subtle/50 p-4 sm:col-span-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-4 text-teal" aria-hidden="true" /> Recording consent
            </p>
            <Controller
              control={control}
              name="consentObtained"
              render={({ field }) => (
                <label htmlFor="call-consent" className="flex items-start gap-2.5 text-sm">
                  <Checkbox
                    id="call-consent"
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    aria-invalid={!!errors.consentObtained}
                    className="mt-0.5"
                  />
                  <span>
                    Customer consent to record and analyze this call was obtained
                    {file && <span className="text-red-600"> *</span>}
                  </span>
                </label>
              )}
            />
            {errors.consentObtained && <p className="text-xs font-medium text-red-600">{errors.consentObtained.message}</p>}
            {consent && (
              <FormField label="Consent note (optional)" htmlFor="call-consent-note" error={errors.consentNote?.message}>
                <Input id="call-consent-note" placeholder="e.g. Verbal consent at the start of the call" {...register("consentNote")} />
              </FormField>
            )}
            {!isEdit && <div className="space-y-1.5">
              <p className="text-[13px] font-medium">Recording (optional)</p>
              <RecordingDropzone
                file={file}
                maxMb={maxRecordingMb}
                progress={progress}
                disabled={isSubmitting}
                error={uploadError}
                onFileChange={(selected, seconds) => {
                  setFile(selected);
                  setUploadError(null);
                  if (selected && seconds && !getValues("duration")) setValue("duration", toMmSs(seconds));
                }}
              />
            </div>}
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {isSubmitting ? (progress !== null ? "Uploading…" : "Saving…") : isEdit ? "Save changes" : "Log call"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
