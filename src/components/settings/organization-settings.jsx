"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { apiFetch, applyFieldErrors } from "@/lib/client-api";
import { organizationSchema } from "@/lib/validation/auth";
import { formatDate } from "@/lib/format";

export function OrganizationSettings({ organization, isAdmin, memberCount }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(organizationSchema), defaultValues: { name: organization.name } });

  async function onSubmit(values) {
    try {
      const { organization: updated } = await apiFetch("/api/organization", { method: "PUT", body: values });
      reset({ name: updated.name });
      toast.success("Organization renamed");
      router.refresh();
    } catch (error) {
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
    }
  }

  return (
    <Card className="max-w-2xl gap-5 px-5 py-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">Organization</h2>
        <p className="text-sm text-muted-foreground">
          {memberCount} active member{memberCount === 1 ? "" : "s"} · created {formatDate(organization.createdAt)}. Data is never shared between organizations.
        </p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-lg gap-4" noValidate>
        <FormField label="Organization name" htmlFor="org-name" required error={errors.name?.message} hint={isAdmin ? undefined : "Only admins can rename the organization."}>
          <Input id="org-name" aria-invalid={!!errors.name} disabled={!isAdmin} {...register("name")} />
        </FormField>
        {isAdmin && (
          <div>
            <Button type="submit" disabled={isSubmitting || !isDirty}>
              {isSubmitting && <Loader2 className="animate-spin" />} Save
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}
