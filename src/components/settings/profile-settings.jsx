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
import { Badge } from "@/components/shared/status-badge";
import { PasswordInput } from "@/components/auth/password-input";
import { apiFetch, applyFieldErrors } from "@/lib/client-api";
import { changePasswordSchema, profileSchema } from "@/lib/validation/auth";
import { ROLES, labelOf } from "@/constants";

function ProfileForm({ user }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name, email: user.email } });

  async function onSubmit(values) {
    try {
      const { user: updated } = await apiFetch("/api/profile", { method: "PUT", body: values });
      reset({ name: updated.name, email: updated.email });
      toast.success("Profile updated");
      router.refresh();
    } catch (error) {
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
    }
  }

  return (
    <Card className="gap-5 px-5 py-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Profile</h2>
        <Badge tone="blue">{labelOf(ROLES, user.role)}</Badge>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-lg gap-4" noValidate>
        <FormField label="Full name" htmlFor="profile-name" required error={errors.name?.message}>
          <Input id="profile-name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
        </FormField>
        <FormField label="Email" htmlFor="profile-email" required error={errors.email?.message} hint="You sign in with this email.">
          <Input id="profile-email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        </FormField>
        <div>
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting && <Loader2 className="animate-spin" />} Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit(values) {
    try {
      await apiFetch("/api/profile/password", { method: "POST", body: values });
      reset();
      toast.success("Password changed");
    } catch (error) {
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
    }
  }

  return (
    <Card className="gap-5 px-5 py-5">
      <h2 className="text-base font-semibold">Change password</h2>
      <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-lg gap-4" noValidate>
        <FormField label="Current password" htmlFor="pw-current" required error={errors.currentPassword?.message}>
          <PasswordInput id="pw-current" autoComplete="current-password" aria-invalid={!!errors.currentPassword} {...register("currentPassword")} />
        </FormField>
        <FormField label="New password" htmlFor="pw-new" required error={errors.newPassword?.message} hint="At least 8 characters.">
          <PasswordInput id="pw-new" autoComplete="new-password" aria-invalid={!!errors.newPassword} {...register("newPassword")} />
        </FormField>
        <FormField label="Confirm new password" htmlFor="pw-confirm" required error={errors.confirmPassword?.message}>
          <PasswordInput id="pw-confirm" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...register("confirmPassword")} />
        </FormField>
        <div>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" />} Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ProfileSettings({ user }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ProfileForm user={user} />
      <PasswordForm />
    </div>
  );
}
