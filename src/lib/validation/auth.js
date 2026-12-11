import { z } from "zod";
import { requiredEmail, requiredText } from "@/lib/validation/common";
import { ROLES } from "@/constants";

const password = z
  .string({ error: "Password is required" })
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters"); // bcrypt only uses the first 72 bytes

export const loginSchema = z.object({
  email: requiredEmail,
  password: z.string({ error: "Password is required" }).min(1, "Password is required").max(72),
});

export const registerSchema = z.object({
  name: requiredText("Name", 80, 2),
  organizationName: requiredText("Organization name", 100, 2),
  email: requiredEmail,
  password,
});

export const createUserSchema = z.object({
  name: requiredText("Name", 80, 2),
  email: requiredEmail,
  password,
  role: z.enum(Object.keys(ROLES), { error: "Choose a role" }),
});

export const updateUserSchema = z
  .object({
    role: z.enum(Object.keys(ROLES)).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => d.role !== undefined || d.isActive !== undefined, "Nothing to update");

export const profileSchema = z.object({
  name: requiredText("Name", 80, 2),
  email: requiredEmail,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(72),
    newPassword: password,
    confirmPassword: z.string().min(1, "Confirm the new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const organizationSchema = z.object({
  name: requiredText("Organization name", 100, 2),
});
