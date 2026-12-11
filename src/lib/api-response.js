import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "@/lib/errors";

/** Successful JSON response. */
export function ok(data, status = 200) {
  return NextResponse.json(data, { status });
}

/** Error JSON response in the shape { error: { code, message, details? } }. */
export function apiError(code, message, status = 400, details) {
  return NextResponse.json(
    { error: { code, message, ...(details ? { details } : {}) } },
    { status }
  );
}

/** Convert zod issues into { field: message } for inline form errors. */
export function zodFieldErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

/**
 * Wrap a route handler so every thrown error becomes a consistent JSON error.
 * Only error codes and IDs are logged, never request bodies or personal data.
 */
export function handleRoute(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AppError) {
        return apiError(error.code, error.message, error.status, error.details);
      }
      if (error instanceof ZodError) {
        return apiError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          fields: zodFieldErrors(error),
        });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2025") return apiError("NOT_FOUND", "Record not found.", 404);
        if (error.code === "P2002") return apiError("CONFLICT", "This record already exists.", 409);
        if (error.code === "P2023") return apiError("NOT_FOUND", "Record not found.", 404);
      }
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error("[api] database connection failed", error.errorCode ?? "");
        return apiError(
          "DATABASE_UNAVAILABLE",
          "Cannot reach the database. Check MONGODB_URI and your Atlas network access list.",
          503
        );
      }
      console.error("[api] unexpected error", error?.name, error?.code ?? "");
      return apiError("INTERNAL_ERROR", "Something went wrong. Please try again.", 500);
    }
  };
}

/** Parse a JSON body safely (returns {} for an empty body). */
export async function readJson(request) {
  try {
    const text = await request.text();
    return text ? JSON.parse(text) : {};
  } catch {
    throw new AppError("INVALID_JSON", "The request body is not valid JSON.", 400);
  }
}
