import { AppError } from "@/lib/errors";

/**
 * Provider-neutral AI errors. Every AI engine (primary and backup) maps its
 * failures to these codes so the UI never needs to know which engine answered.
 */
export const AI_MESSAGES = {
  AI_NOT_CONFIGURED: "AI is not configured on this server. Add an AI API key to the .env file and restart the server.",
  AI_RATE_LIMIT: "The AI service is busy right now (usage limit reached). Please try again in a minute.",
  AI_DAILY_LIMIT: "Today's AI usage limit has been reached. Please try again later.",
  AI_TIMEOUT: "The AI service took too long to respond. Please try again.",
  AI_UNAVAILABLE: "The AI service is temporarily unavailable. Please try again in a moment.",
  AI_AUTH: "The AI service rejected the server's API key. Check the AI keys in .env.",
  AI_MODEL_NOT_FOUND: "The configured AI model is not available. Check the AI model settings in .env.",
  AI_BAD_REQUEST: "The AI service could not process this request.",
  AI_BLOCKED: "The AI service declined to process this content (safety filter).",
  AI_EMPTY: "The AI service returned an empty response. Please try again.",
  AI_INVALID_JSON: "The AI service returned a response in an unexpected format. Please try again.",
  AI_NETWORK: "Could not reach the AI service. Check the server's internet connection.",
  AI_ERROR: "The AI service returned an unexpected error. Please try again.",
};

const STATUS = {
  AI_NOT_CONFIGURED: 503,
  AI_RATE_LIMIT: 429,
  AI_TIMEOUT: 504,
  AI_UNAVAILABLE: 503,
  AI_AUTH: 502,
  AI_MODEL_NOT_FOUND: 502,
  AI_BAD_REQUEST: 502,
  AI_BLOCKED: 422,
  AI_EMPTY: 502,
  AI_INVALID_JSON: 502,
  AI_NETWORK: 503,
  AI_ERROR: 502,
};

/** Build an AI error. `message` overrides the default text for the code. */
export function aiError(code, message, details) {
  return new AppError(code, message ?? AI_MESSAGES[code] ?? AI_MESSAGES.AI_ERROR, STATUS[code] ?? 502, details);
}

export const notConfiguredError = () => aiError("AI_NOT_CONFIGURED");

/** Errors worth retrying on another engine (infrastructure problems, not bad output). */
export const FAILOVER_CODES = [
  "AI_NOT_CONFIGURED",
  "AI_RATE_LIMIT",
  "AI_TIMEOUT",
  "AI_UNAVAILABLE",
  "AI_AUTH",
  "AI_MODEL_NOT_FOUND",
  "AI_NETWORK",
  "AI_EMPTY",
  "AI_ERROR",
];

/** Map an HTTP status + error text to an AI error code (shared by the engines). */
export function codeForFailure({ status, text = "", timedOut = false }) {
  if (timedOut) return "AI_TIMEOUT";
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(text)) return "AI_RATE_LIMIT";
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|invalid api key|PERMISSION_DENIED/i.test(text)) return "AI_AUTH";
  if (status === 404 || /model_not_found|not found for API version|does not exist|is not found|NOT_FOUND/i.test(text)) return "AI_MODEL_NOT_FOUND";
  if (status === 400 || status === 413 || status === 422) return "AI_BAD_REQUEST";
  if (status >= 500 || /UNAVAILABLE|overloaded|INTERNAL/i.test(text)) return "AI_UNAVAILABLE";
  if (/fetch failed|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|network/i.test(text)) return "AI_NETWORK";
  return "AI_ERROR";
}

/** Remove ```json fences some models add despite JSON mode. */
export function stripFences(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}
