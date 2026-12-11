/**
 * Application error with a stable code, a user-safe message and an HTTP status.
 * Services throw these; route handlers turn them into JSON with api-response.js.
 */
export class AppError extends Error {
  constructor(code, message, status = 400, details) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const Errors = {
  unauthorized: () => new AppError("UNAUTHORIZED", "Please sign in to continue.", 401),
  forbidden: (message = "You do not have permission to do this.") =>
    new AppError("FORBIDDEN", message, 403),
  notFound: (what = "Record") => new AppError("NOT_FOUND", `${what} not found.`, 404),
  badRequest: (message, details) => new AppError("BAD_REQUEST", message, 400, details),
  conflict: (message, details) => new AppError("CONFLICT", message, 409, details),
  rateLimited: (message = "Too many requests. Please wait a moment and try again.") =>
    new AppError("RATE_LIMITED", message, 429),
};
