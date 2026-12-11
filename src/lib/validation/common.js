import { z } from "zod";

/**
 * Shared building blocks for validation schemas.
 * Every schema is "idempotent": parsing already-parsed output gives the same
 * result. That lets a form validate with zodResolver and the API validate the
 * submitted (already transformed) values again with the same schema.
 */

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ID");

/** Optional ObjectId: "" / undefined / null all become null. */
export const optionalObjectId = z.preprocess(
  (v) => (v === "" || v === undefined || v === "none" ? null : v),
  objectId.nullable()
);

/** Required trimmed text with a length limit. */
export const requiredText = (label, max, min = 1) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, min > 1 ? `${label} must be at least ${min} characters` : `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

/** Optional trimmed text: empty becomes null. */
export const optionalText = (max) =>
  z
    .preprocess((v) => (v === null || v === undefined ? "" : v), z.string().trim().max(max, `Must be at most ${max} characters`))
    .transform((v) => (v === "" ? null : v));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Optional email, lower-cased; empty becomes null. */
export const optionalEmail = z
  .preprocess(
    (v) => (typeof v === "string" ? v.trim().toLowerCase() : v === null || v === undefined ? "" : v),
    z
      .string()
      .max(254, "Email is too long")
      .refine((v) => v === "" || EMAIL_RE.test(v), "Enter a valid email address")
  )
  .transform((v) => (v === "" ? null : v));

/** Required email, lower-cased. */
export const requiredEmail = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .refine((v) => EMAIL_RE.test(v), "Enter a valid email address");

/**
 * Normalize a phone number for duplicate detection.
 * Indian numbers (with or without +91 / 91 / 0) become +91XXXXXXXXXX.
 * Other international numbers written with a leading "+" become +<digits>.
 * Returns null when the number is not valid.
 */
export function normalizePhone(raw) {
  if (raw === null || raw === undefined) return null;
  const value = String(raw).trim();
  if (!value || !/^\+?[\d\s\-().]{7,22}$/.test(value)) return null;
  const hasPlus = value.startsWith("+");
  let digits = value.replace(/\D/g, "");

  if (!hasPlus) {
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
    return digits.length === 10 && /^[6-9]/.test(digits) ? `+91${digits}` : null;
  }
  if (digits.startsWith("91") && digits.length === 12) {
    const rest = digits.slice(2);
    return /^[6-9]/.test(rest) ? `+91${rest}` : null;
  }
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

/** Optional phone number (kept as typed, validated with normalizePhone). */
export const optionalPhone = z
  .preprocess(
    (v) => (typeof v === "string" ? v.trim() : v === null || v === undefined ? "" : String(v)),
    z
      .string()
      .max(25, "Phone number is too long")
      .refine(
        (v) => v === "" || normalizePhone(v) !== null,
        "Enter a valid phone number, e.g. +91 98765 43210"
      )
  )
  .transform((v) => (v === "" ? null : v));

/** Accept Date, ISO string or datetime-local string. */
export const dateTime = (label = "Date") =>
  z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.coerce.date({ error: `${label} is required` }).refine((d) => !Number.isNaN(d.getTime()), `${label} is invalid`)
  );

/** Boolean from checkbox / form values ("true", "on", true). */
export const looseBoolean = z.preprocess(
  (v) => v === true || v === "true" || v === "on" || v === 1 || v === "1",
  z.boolean()
);

/** Keys of a constants map as a zod enum. */
export const enumOf = (map, message) =>
  z.enum(Object.keys(map), { error: message ?? "Choose a valid option" });
