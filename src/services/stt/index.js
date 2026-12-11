import "server-only";
import { env, isGroqConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { groqSttProvider } from "./groq-stt";
import { geminiSttProvider } from "./gemini-stt";
import { sarvamProvider } from "./sarvam";

/**
 * Speech-to-text providers. Transcripts are always produced from the call
 * recording: there is no manual transcript entry.
 *
 * Every provider exports:
 *   id, label, source (TranscriptSource enum value), isConfigured(), notes, setupHint
 *   transcribe({ filePath, buffer, mimeType, extension, sizeBytes, durationSeconds, languageHint })
 *     => { text, language, confidence, warnings[] }
 *
 * STT_PROVIDER in .env selects the first choice: groq (fast Whisper, default when
 * GROQ_API_KEY is set) | gemini | sarvam. If the first choice fails with a
 * service error, the next configured provider (groq ↔ gemini) is tried.
 */
const PROVIDERS = {
  groq: groqSttProvider,
  gemini: geminiSttProvider,
  sarvam: sarvamProvider,
};

function primaryId() {
  return env.STT_PROVIDER ?? (isGroqConfigured() ? "groq" : "gemini");
}

/** Configured providers in the order they should be tried. */
export function getSttProviders() {
  const first = primaryId();
  const order = [first, ...["groq", "gemini"].filter((id) => id !== first)];
  return order.map((id) => PROVIDERS[id]).filter((p) => p.isConfigured());
}

export function getSttProvider() {
  return getSttProviders()[0] ?? PROVIDERS[primaryId()];
}

/** Status for the Settings page and the call page (no secrets, no vendor names). */
export function getSttStatus() {
  const providers = getSttProviders();
  const first = providers[0] ?? PROVIDERS[primaryId()];
  return {
    label: "Automatic transcription",
    configured: providers.length > 0,
    canGenerate: providers.length > 0,
    fast: first.id === "groq" && providers.length > 0,
    hasBackup: providers.length > 1,
    notes: first.notes,
    setupHint: providers.length ? null : PROVIDERS[primaryId()].setupHint,
  };
}

export function assertSttAvailable() {
  const providers = getSttProviders();
  if (!providers.length) {
    throw new AppError("STT_NOT_CONFIGURED", `Automatic transcription is not configured: ${PROVIDERS[primaryId()].setupHint}`, 503);
  }
  return providers;
}

/** Errors that mean "this service failed", so another provider may succeed. */
export const STT_FAILOVER_CODES = [
  "AI_NOT_CONFIGURED",
  "AI_RATE_LIMIT",
  "AI_TIMEOUT",
  "AI_UNAVAILABLE",
  "AI_AUTH",
  "AI_MODEL_NOT_FOUND",
  "AI_NETWORK",
  "AI_BAD_REQUEST",
  "AI_ERROR",
  "AI_EMPTY",
  "AI_INVALID_JSON",
  "STT_FAILED",
  "STT_EMPTY",
];
