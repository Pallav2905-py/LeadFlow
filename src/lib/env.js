import "server-only";
import { z } from "zod";

/**
 * Server-side environment validation.
 *
 * Required: MONGODB_URI and NEXTAUTH_SECRET (the app cannot work without them).
 * Optional: Gemini, speech-to-text and RA-CMF settings. When they are missing,
 * the related features show a "not configured" state instead of crashing.
 *
 * Values are never logged and never sent to the browser.
 */

const emptyToUndefined = (value) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().trim().optional());
const positiveIntWithDefault = (fallback) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(fallback));

const envSchema = z.object({
  MONGODB_URI: optionalString,
  NEXTAUTH_SECRET: optionalString,
  NEXTAUTH_URL: optionalString,
  GEMINI_API_KEY: optionalString,
  /** Optional: route Gemini requests through a proxy / API gateway. Leave empty normally. */
  GEMINI_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  GEMINI_MODEL: z.preprocess(emptyToUndefined, z.string().trim().default("gemini-3.8-flash")),
  /** Optional: model to retry with when GEMINI_MODEL hits its free-tier quota (quotas are per model). */
  GEMINI_FALLBACK_MODEL: optionalString,
  /** Groq: fast speech-to-text (Whisper) and backup model for analysis / assistant. */
  GROQ_API_KEY: optionalString,
  GROQ_MODEL: z.preprocess(emptyToUndefined, z.string().trim().default("openai/gpt-oss-120b")),
  GROQ_STT_MODEL: z.preprocess(emptyToUndefined, z.string().trim().default("whisper-large-v3")),
  /** Small, very fast model for quick jobs such as speaker labelling. */
  GROQ_FAST_MODEL: z.preprocess(emptyToUndefined, z.string().trim().default("openai/gpt-oss-20b")),
  /** Optional: route Groq requests through a proxy. Leave empty normally. */
  GROQ_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  GEMINI_TEMPERATURE: z.preprocess(
    emptyToUndefined,
    z.coerce.number().min(0).max(2).default(0.2)
  ),
  /** Development aid: makes every Gemini call fail with a 429 so the UI can be tested */
  GEMINI_SIMULATE_RATE_LIMIT: z.preprocess(
    emptyToUndefined,
    z.enum(["true", "false"]).default("false")
  ),
  /**
   * Automatic transcription provider: groq (fast, Whisper) | gemini | sarvam.
   * Empty = groq when GROQ_API_KEY is set, otherwise gemini. The old "manual"
   * value is treated as empty: transcripts always come from the recording.
   */
  STT_PROVIDER: z.preprocess((v) => {
    if (typeof v !== "string") return v;
    const value = v.trim().toLowerCase();
    return value === "" || value === "manual" ? undefined : value;
  }, z.enum(["groq", "gemini", "sarvam"]).optional()),
  SARVAM_API_KEY: optionalString,
  MAX_RECORDING_MB: positiveIntWithDefault(20),
  MAX_IMPORT_MB: positiveIntWithDefault(5),
  RA_CMF_INFERENCE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Only variable names are printed, never values.
    const names = [...new Set(parsed.error.issues.map((i) => i.path.join(".")))];
    console.error(`[env] Invalid environment variables: ${names.join(", ")}. Check your .env file.`);
    // Fall back to defaults for the invalid optional values so the app still starts.
    const fallback = { ...process.env };
    for (const name of names) delete fallback[name];
    return envSchema.parse(fallback);
  }
  const env = parsed.data;
  if (!env.MONGODB_URI) {
    console.error("[env] MONGODB_URI is not set. Copy .env.example to .env and fill it in.");
  }
  if (!env.NEXTAUTH_SECRET) {
    console.error("[env] NEXTAUTH_SECRET is not set. Generate one with `npx auth secret`.");
  }
  return env;
}

export const env = loadEnv();

export const isGeminiConfigured = () => Boolean(env.GEMINI_API_KEY);
export const isGroqConfigured = () => Boolean(env.GROQ_API_KEY);
/** True when at least one AI engine (primary or backup) can answer. */
export const isAiConfigured = () => isGeminiConfigured() || isGroqConfigured();
export const isRaCmfConfigured = () => Boolean(env.RA_CMF_INFERENCE_URL);
export const maxRecordingBytes = () => env.MAX_RECORDING_MB * 1024 * 1024;
export const maxImportBytes = () => env.MAX_IMPORT_MB * 1024 * 1024;
