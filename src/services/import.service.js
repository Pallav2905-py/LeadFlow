import "server-only";
import crypto from "node:crypto";
import path from "node:path";
import Papa from "papaparse";
import ExcelJS from "exceljs";

import { prisma } from "@/lib/prisma";
import { AppError, Errors } from "@/lib/errors";
import { env, maxImportBytes } from "@/lib/env";
import { isAdmin } from "@/lib/permissions";
import { leadSchema } from "@/lib/validation/lead";
import { normalizePhone } from "@/lib/validation/common";
import { LEAD_SOURCES, LEAD_STATUSES } from "@/constants";
import { assertAssignableUser } from "@/services/user.service";

export const MAX_IMPORT_ROWS = 2000;

/** LeadFlow fields a column can be mapped to, with header names we recognise automatically. */
export const IMPORT_FIELDS = [
  { key: "name", label: "Full name", required: true, aliases: ["name", "full name", "fullname", "lead name", "customer name", "contact name", "contact", "customer"] },
  { key: "phone", label: "Phone", aliases: ["phone", "phone number", "mobile", "mobile number", "mobile no", "contact number", "whatsapp", "whatsapp number", "tel", "telephone"] },
  { key: "email", label: "Email", aliases: ["email", "email address", "e-mail", "mail", "email id"] },
  { key: "company", label: "Company", aliases: ["company", "company name", "organisation", "organization", "business", "firm"] },
  { key: "productInterest", label: "Product interest", aliases: ["product interest", "product", "interest", "interested in", "requirement", "service"] },
  { key: "source", label: "Source", aliases: ["source", "lead source", "channel"] },
  { key: "location", label: "Location", aliases: ["location", "city", "address", "state", "region", "area"] },
  { key: "status", label: "Status", aliases: ["status", "lead status", "stage"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "remarks", "comments", "comment", "description"] },
];

const FIELD_KEYS = IMPORT_FIELDS.map((f) => f.key);
const squash = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Guess a header for each field from its name. */
export function suggestMapping(headers) {
  const mapping = {};
  const used = new Set();
  for (const field of IMPORT_FIELDS) {
    const match = headers.find((h) => !used.has(h) && (field.aliases.includes(squash(h)) || squash(h) === squash(field.label)));
    if (match) {
      mapping[field.key] = match;
      used.add(match);
    }
  }
  return mapping;
}

/* ───────────── parsing ───────────── */

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) return value.richText.map((r) => r.text).join("");
    if ("text" in value && value.text !== undefined) return cellText(value.text);
    if ("result" in value) return cellText(value.result);
    if ("hyperlink" in value) return String(value.hyperlink).replace(/^mailto:/i, "");
    if ("error" in value) return "";
    return "";
  }
  return String(value);
}

function uniqueHeaders(raw) {
  const seen = new Map();
  return raw.map((h, i) => {
    let name = String(h ?? "").trim() || `Column ${i + 1}`;
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    if (count) name = `${name} (${count + 1})`;
    return name;
  });
}

async function parseXlsx(buffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new AppError("INVALID_FILE", "This Excel file could not be read. Save it as .xlsx or CSV and try again.", 400);
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new AppError("EMPTY_FILE", "The workbook has no sheets.", 400);
  const rows = [];
  let headers = null;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = [];
    for (let c = 1; c <= row.cellCount; c += 1) values.push(cellText(row.getCell(c).value).trim());
    if (!headers) {
      headers = uniqueHeaders(values);
      return;
    }
    rows.push(values);
  });
  if (!headers) throw new AppError("EMPTY_FILE", "The first sheet is empty.", 400);
  return { headers, rows: rows.map((values) => Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""]))) };
}

function parseCsv(buffer) {
  const text = buffer.toString("utf8").replace(/^﻿/, "");
  if (text.includes("\u0000")) throw new AppError("INVALID_FILE", "This does not look like a text CSV file.", 400);
  const result = Papa.parse(text, { header: false, skipEmptyLines: "greedy" });
  const [first, ...rest] = result.data;
  if (!first) throw new AppError("EMPTY_FILE", "The file is empty.", 400);
  const headers = uniqueHeaders(first);
  return {
    headers,
    rows: rest.map((values) => Object.fromEntries(headers.map((h, i) => [h, String(values[i] ?? "").trim()]))),
  };
}

/** Step 1: read an uploaded CSV/XLSX and return its columns and rows. Nothing is saved. */
export async function parseImportFile(file) {
  if (!file || typeof file.arrayBuffer !== "function" || file.size === 0) throw Errors.badRequest("Choose a CSV or Excel file.");
  if (file.size > maxImportBytes()) throw new AppError("FILE_TOO_LARGE", `Import files are limited to ${env.MAX_IMPORT_MB} MB.`, 413);
  const extension = path.extname(String(file.name || "")).slice(1).toLowerCase();
  if (!["csv", "xlsx"].includes(extension)) throw new AppError("UNSUPPORTED_FILE", "Upload a .csv or .xlsx file.", 415);

  const buffer = Buffer.from(await file.arrayBuffer());
  const isZip = buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (extension === "xlsx" && !isZip) throw new AppError("UNSUPPORTED_FILE", "The file content is not a valid .xlsx workbook.", 415);
  if (extension === "csv" && isZip) throw new AppError("UNSUPPORTED_FILE", "This is an Excel file – rename it to .xlsx or export it as CSV.", 415);

  const { headers, rows } = extension === "xlsx" ? await parseXlsx(buffer) : parseCsv(buffer);
  const nonEmpty = rows.filter((r) => Object.values(r).some((v) => String(v).trim()));
  if (!nonEmpty.length) throw new AppError("EMPTY_FILE", "The file has a header row but no data rows.", 400);
  if (nonEmpty.length > MAX_IMPORT_ROWS) {
    throw new AppError("TOO_MANY_ROWS", `The file has ${nonEmpty.length} rows. Import up to ${MAX_IMPORT_ROWS} rows at a time.`, 400);
  }
  return { fileName: String(file.name).slice(0, 120), headers, rows: nonEmpty, mapping: suggestMapping(headers) };
}

/* ───────────── validation ───────────── */

function matchEnum(map, value, fallback) {
  const text = squash(value);
  if (!text) return fallback;
  const hit = Object.entries(map).find(([key, meta]) => squash(key) === text || squash(meta.label) === text);
  return hit ? hit[0] : null;
}

/** Build lead input from one row using the column mapping. */
function rowToLead(row, mapping) {
  const get = (key) => (mapping[key] ? String(row[mapping[key]] ?? "").trim() : "");
  const sourceText = get("source");
  const statusText = get("status");
  const source = matchEnum(LEAD_SOURCES, sourceText, "IMPORT");
  const status = matchEnum(LEAD_STATUSES, statusText, "NEW");
  const warnings = [];
  if (source === null) warnings.push(`Unknown source “${sourceText}” – saved as Import`);
  if (status === null) warnings.push(`Unknown status “${statusText}” – saved as New`);
  return {
    input: {
      name: get("name"),
      email: get("email"),
      phone: get("phone"),
      company: get("company"),
      productInterest: get("productInterest"),
      location: get("location"),
      notes: get("notes"),
      source: source ?? "IMPORT",
      status: status ?? "NEW",
    },
    warnings,
  };
}

function validateMapping(mapping) {
  const clean = {};
  for (const [key, header] of Object.entries(mapping ?? {})) {
    if (FIELD_KEYS.includes(key) && typeof header === "string" && header) clean[key] = header;
  }
  if (!clean.name) throw Errors.badRequest("Map a column to Full name.");
  if (!clean.phone && !clean.email) throw Errors.badRequest("Map a column to Phone or Email (every lead needs one).");
  return clean;
}

/**
 * Step 3: validate every row and find duplicates (in the database and inside
 * the file). Returns one result per row in the same order.
 */
export async function previewImport(user, { mapping, rows }) {
  const cleanMapping = validateMapping(mapping);
  const results = rows.map((row, index) => {
    const { input, warnings } = rowToLead(row, cleanMapping);
    const parsed = leadSchema.safeParse(input);
    if (!parsed.success) {
      const errors = {};
      for (const issue of parsed.error.issues) errors[issue.path[0] ?? "row"] ??= issue.message;
      return { index, status: "invalid", errors, warnings, lead: input };
    }
    return { index, status: "valid", errors: null, warnings, lead: parsed.data };
  });

  const valid = results.filter((r) => r.status === "valid");
  const emails = [...new Set(valid.map((r) => r.lead.email).filter(Boolean))];
  const phones = [...new Set(valid.map((r) => normalizePhone(r.lead.phone)).filter(Boolean))];
  const existing =
    emails.length || phones.length
      ? await prisma.lead.findMany({
          where: {
            organizationId: user.organizationId,
            OR: [...(emails.length ? [{ email: { in: emails } }] : []), ...(phones.length ? [{ phoneNormalized: { in: phones } }] : [])],
          },
          select: { id: true, name: true, email: true, phoneNormalized: true },
        })
      : [];
  const byEmail = new Map(existing.filter((l) => l.email).map((l) => [l.email, l]));
  const byPhone = new Map(existing.filter((l) => l.phoneNormalized).map((l) => [l.phoneNormalized, l]));
  const seenEmail = new Map();
  const seenPhone = new Map();

  for (const result of valid) {
    const email = result.lead.email;
    const phone = normalizePhone(result.lead.phone);
    const dbMatch = (email && byEmail.get(email)) || (phone && byPhone.get(phone));
    let fileMatch = null;
    if (email && seenEmail.has(email)) fileMatch = seenEmail.get(email);
    else if (phone && seenPhone.has(phone)) fileMatch = seenPhone.get(phone);
    if (dbMatch) {
      result.status = "duplicate";
      result.duplicateOf = { type: "existing", id: dbMatch.id, name: dbMatch.name };
    } else if (fileMatch !== null) {
      result.status = "duplicate";
      result.duplicateOf = { type: "file", row: fileMatch + 2 };
    }
    if (email && !seenEmail.has(email)) seenEmail.set(email, result.index);
    if (phone && !seenPhone.has(phone)) seenPhone.set(phone, result.index);
  }

  const counts = { total: results.length, valid: 0, invalid: 0, duplicate: 0 };
  for (const r of results) counts[r.status] += 1;
  return { mapping: cleanMapping, results, counts };
}

/** 24-hex ObjectId (timestamp + random) so activities can reference leads created with createMany. */
function newObjectId() {
  const time = Math.floor(Date.now() / 1000).toString(16).padStart(8, "0");
  return time + crypto.randomBytes(8).toString("hex");
}

/**
 * Step 4: create the leads. Rows are validated again on the server; invalid
 * rows are returned as rejected, duplicates are skipped or imported as chosen.
 */
export async function commitImport(user, { mapping, rows, duplicates, assignedToId, fileName }) {
  if (assignedToId) {
    if (!isAdmin(user) && assignedToId !== user.id) throw Errors.forbidden("Sales reps can assign leads only to themselves.");
    await assertAssignableUser(user, assignedToId);
  }
  const preview = await previewImport(user, { mapping, rows });
  const toCreate = preview.results.filter((r) => r.status === "valid" || (r.status === "duplicate" && duplicates === "import"));
  const skipped = preview.results.filter((r) => r.status === "duplicate" && duplicates !== "import");
  const rejected = preview.results.filter((r) => r.status === "invalid");

  const now = new Date();
  const leads = toCreate.map((r) => ({
    id: newObjectId(),
    organizationId: user.organizationId,
    createdById: user.id,
    name: r.lead.name,
    email: r.lead.email ?? null,
    phone: r.lead.phone ?? null,
    phoneNormalized: normalizePhone(r.lead.phone),
    company: r.lead.company ?? null,
    productInterest: r.lead.productInterest ?? null,
    source: r.lead.source,
    location: r.lead.location ?? null,
    notes: r.lead.notes ?? null,
    status: r.lead.status,
    assignedToId: assignedToId ?? null,
    createdAt: now,
  }));

  for (let i = 0; i < leads.length; i += 500) {
    const chunk = leads.slice(i, i + 500);
    await prisma.lead.createMany({ data: chunk });
    await prisma.activity.createMany({
      data: chunk.map((lead) => ({
        organizationId: user.organizationId,
        leadId: lead.id,
        userId: user.id,
        type: "LEAD_IMPORTED",
        description: `Imported from ${fileName || "a file"} by ${user.name}`,
        createdAt: now,
      })),
    });
  }

  return {
    imported: leads.length,
    skipped: skipped.length,
    rejected: rejected.map((r) => ({ row: r.index + 2, errors: r.errors })),
  };
}
