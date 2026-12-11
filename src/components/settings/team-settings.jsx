"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField, NativeSelect } from "@/components/shared/form-field";
import { Badge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { PasswordInput } from "@/components/auth/password-input";
import { invalidateTeam } from "@/hooks/use-team";
import { apiFetch, applyFieldErrors } from "@/lib/client-api";
import { createUserSchema } from "@/lib/validation/auth";
import { formatDate } from "@/lib/format";
import { ROLES, labelOf, toOptions } from "@/constants";

function AddUserDialog({ open, onOpenChange }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(createUserSchema), defaultValues: { name: "", email: "", password: "", role: "SALES_REP" } });

  async function onSubmit(values) {
    try {
      const { user } = await apiFetch("/api/users", { method: "POST", body: values });
      toast.success(`${user.name} added`, { description: "Share the temporary password with them securely and ask them to change it." });
      invalidateTeam();
      reset();
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      if (!applyFieldErrors(error, setError)) toast.error(error.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add team member</DialogTitle>
          <DialogDescription>They sign in with this email and the temporary password you set. No email is sent.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
          <FormField label="Full name" htmlFor="new-user-name" required error={errors.name?.message}>
            <Input id="new-user-name" aria-invalid={!!errors.name} {...register("name")} />
          </FormField>
          <FormField label="Email" htmlFor="new-user-email" required error={errors.email?.message}>
            <Input id="new-user-email" type="email" aria-invalid={!!errors.email} {...register("email")} />
          </FormField>
          <FormField label="Temporary password" htmlFor="new-user-password" required error={errors.password?.message} hint="At least 8 characters.">
            <PasswordInput id="new-user-password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
          </FormField>
          <FormField label="Role" htmlFor="new-user-role" required error={errors.role?.message}>
            <NativeSelect id="new-user-role" {...register("role")}>
              {toOptions(ROLES).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />} Add member
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TeamSettings({ team, currentUserId, isAdmin }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState(null);

  async function update(member, body, message) {
    setBusyId(member.id);
    try {
      await apiFetch(`/api/users/${member.id}`, { method: "PATCH", body });
      toast.success(message);
      invalidateTeam();
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold">Team</h2>
          <p className="text-sm text-muted-foreground">
            Admins see every lead. Sales reps see leads assigned to them and unassigned leads.
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => setAdding(true)}>
            <UserPlus /> Add member
          </Button>
        )}
      </div>
      <Table containerClassName="overflow-x-auto">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-5 text-xs">Member</TableHead>
            <TableHead className="text-xs">Role</TableHead>
            <TableHead className="text-xs">Joined</TableHead>
            <TableHead className="pr-5 text-xs">Active</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {team.map((member) => {
            const self = member.id === currentUserId;
            const busy = busyId === member.id;
            return (
              <TableRow key={member.id} className={member.isActive ? "" : "opacity-60"}>
                <TableCell className="pl-5">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={member.name} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {member.name} {self && <span className="font-normal text-muted-foreground">(you)</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  {isAdmin && !self ? (
                    <NativeSelect
                      aria-label={`Role of ${member.name}`}
                      value={member.role}
                      disabled={busy}
                      className="h-8 w-36 text-[13px]"
                      onChange={(e) => update(member, { role: e.target.value }, `${member.name} is now ${labelOf(ROLES, e.target.value)}`)}
                    >
                      {toOptions(ROLES).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <Badge tone={member.role === "ADMIN" ? "blue" : "slate"}>{labelOf(ROLES, member.role)}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-[13px] text-muted-foreground">{formatDate(member.createdAt)}</TableCell>
                <TableCell className="pr-5">
                  {isAdmin && !self ? (
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={member.isActive}
                        disabled={busy}
                        aria-label={`${member.isActive ? "Deactivate" : "Activate"} ${member.name}`}
                        onCheckedChange={(checked) =>
                          update(member, { isActive: checked }, checked ? `${member.name} reactivated` : `${member.name} deactivated – they can no longer sign in`)
                        }
                      />
                      {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                    </div>
                  ) : (
                    <Badge tone={member.isActive ? "green" : "gray"}>{member.isActive ? "Active" : "Inactive"}</Badge>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {!isAdmin && <p className="border-t px-5 py-3 text-xs text-muted-foreground">Only admins can add members or change roles.</p>}
      <AddUserDialog open={adding} onOpenChange={setAdding} />
    </Card>
  );
}
