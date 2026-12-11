"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { registerSchema } from "@/lib/validation/auth";
import { registerAction } from "@/lib/actions/auth-actions";

export function RegisterForm() {
  const [serverError, setServerError] = useState(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", organizationName: "", email: "", password: "" },
  });

  const onSubmit = (values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await registerAction(values);
      if (result?.error) {
        setServerError(result.error);
        for (const [field, message] of Object.entries(result.fields ?? {})) setError(field, { message });
      }
    });
  };

  return (
    <div className="rounded-xl border bg-card p-6 shadow-card sm:p-8">
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Create your workspace</h1>
        <p className="text-sm text-muted-foreground">You will be the admin of a new LeadFlow organization.</p>
      </div>

      {serverError && (
        <p role="alert" className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">
          <AlertCircle className="size-4 shrink-0" /> {serverError}
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField label="Your name" htmlFor="name" required error={errors.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
        </FormField>
        <FormField label="Organization name" htmlFor="organizationName" required error={errors.organizationName?.message}>
          <Input id="organizationName" autoComplete="organization" aria-invalid={!!errors.organizationName} {...register("organizationName")} />
        </FormField>
        <FormField label="Work email" htmlFor="email" required error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" aria-invalid={!!errors.email} {...register("email")} />
        </FormField>
        <FormField label="Password" htmlFor="password" required error={errors.password?.message} hint="At least 8 characters.">
          <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
        </FormField>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
