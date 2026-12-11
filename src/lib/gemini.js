import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { env, isGeminiConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { aiError, codeForFailure, notConfiguredError, stripFences } from "@/lib/ai/errors";

/**
 * Primary AI engine (Google Gemini). Use it through @/lib/llm, which adds the
 * backup engine; only the audio transcription provider calls it directly.
 *
 * - Server-side only; the API key never reaches the browser and is never logged.
 * - Failures become provider-neutral AppErrors (see @/lib/ai/errors), so nothing
 *   shown to users names the provider.
 * - If GEMINI_FALLBACK_MODEL is set, a quota or overload error on GEMINI_MODEL is
 *   retried once with the fallback model.
 */

let client = null;

/** Lazily created SDK client. Throws AI_NOT_CONFIGURED without a key. */
export function getGeminiClient() {
  if (!isGeminiConfigured()) throw notConfiguredError();
  client ??= new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
    ...(env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: env.GEMINI_BASE_URL } } : {}),
  });
  return client;
}

export function getGeminiModel() {
  return env.GEMINI_MODEL;
}

/** Translate SDK / network errors into neutral AI errors (no secrets in messages). */
function mapError(error, timedOut) {
  if (error instanceof AppError) return error;
  const status = error instanceof ApiError ? error.status : Number(error?.status ?? error?.code);
  const text = String(error?.message ?? "");
  const code = codeForFailure({ status, text, timedOut: timedOut || error?.name === "AbortError" });
  if (code === "AI_RATE_LIMIT" && /per day|PerDay/i.test(text)) {
    return aiError("AI_RATE_LIMIT", undefined, { daily: true });
  }
  return aiError(code);
}

const BLOCK_REASONS = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"];

/**
 * Call generateContent with timeout and error mapping.
 * @param {{ contents: any, systemInstruction?: string, responseSchema?: object,
 *           temperature?: number, maxOutputTokens?: number, timeoutMs?: number }} options
 * @returns {Promise<{ text: string, finishReason: string|undefined, model: string }>}
 */
const FALLBACK_CODES = ["AI_RATE_LIMIT", "AI_UNAVAILABLE"];

export async function generateContent(options) {
  if (env.GEMINI_SIMULATE_RATE_LIMIT === "true") {
    // Development aid (see .env.example): behave exactly like a real 429.
    throw aiError("AI_RATE_LIMIT");
  }
  const primary = getGeminiModel();
  const fallback = env.GEMINI_FALLBACK_MODEL;
  try {
    return await generateWithModel(primary, options);
  } catch (error) {
    // Quotas and overload are per model, so another model may still be able to answer.
    if (!FALLBACK_CODES.includes(error?.code) || !fallback || fallback === primary) throw error;
    console.warn("[ai:primary] model unavailable, retrying with its fallback model", { code: error.code });
    return generateWithModel(fallback, options);
  }
}

async function generateWithModel(model, { contents, systemInstruction, responseSchema, temperature, maxOutputTokens, timeoutMs = 60_000 }) {
  const ai = getGeminiClient();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents,
      config: {
        ...(systemInstruction ? { systemInstruction } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
        ...(responseSchema ? { responseMimeType: "application/json", responseSchema } : {}),
        abortSignal: controller.signal,
      },
    });
  } catch (error) {
    const mapped = mapError(error, controller.signal.aborted);
    console.error("[ai:primary] request failed", mapped.code, { status: Number(error?.status) || null });
    throw mapped;
  } finally {
    clearTimeout(timer);
  }

  if (response?.promptFeedback?.blockReason) {
    throw aiError("AI_BLOCKED");
  }
  const candidate = response?.candidates?.[0];
  if (candidate?.finishReason && BLOCK_REASONS.includes(candidate.finishReason)) {
    throw aiError("AI_BLOCKED");
  }
  let text = "";
  try {
    text = response?.text ?? "";
  } catch {
    text = "";
  }
  if (!text.trim()) {
    throw aiError("AI_EMPTY");
  }
  return { text, finishReason: candidate?.finishReason, model };
}

/**
 * generateContent + JSON.parse. Throws AI_INVALID_JSON on malformed output
 * (callers decide whether to retry).
 */
export async function generateJson(options) {
  const result = await generateContent(options);
  try {
    return { ...result, data: JSON.parse(stripFences(result.text)) };
  } catch {
    throw aiError("AI_INVALID_JSON");
  }
}
