import "server-only";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";

/**
 * Sarvam AI speech-to-text adapter (Indian languages, code-mixed speech).
 *
 * Uses the synchronous REST endpoint, which accepts at most 30 seconds of
 * audio per request. Longer recordings need Sarvam's Batch API, which is not
 * wired up yet (see README "Speech-to-text").
 *
 * Docs: https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe
 */
const ENDPOINT = "https://api.sarvam.ai/speech-to-text";
const MODEL = "saaras:v4";
const MAX_SECONDS = 30;

const LANGUAGE_NAMES = { "hi-IN": "Hindi", "mr-IN": "Marathi", "en-IN": "English" };

const MIME = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4" };

export const sarvamProvider = {
  id: "sarvam",
  label: "Automatic transcription",
  source: "STT_SARVAM",
  notes: `Sarvam's real-time REST API accepts recordings up to ${MAX_SECONDS} seconds. Longer calls need the Batch API (not yet integrated).`,
  isConfigured: () => Boolean(env.SARVAM_API_KEY),
  setupHint: "add SARVAM_API_KEY to .env (or set STT_PROVIDER=groq) and restart the server.",

  async transcribe({ buffer, extension, durationSeconds, languageHint, originalName }) {
    if (!env.SARVAM_API_KEY) {
      throw new AppError("STT_NOT_CONFIGURED", "Add SARVAM_API_KEY to .env to use Sarvam transcription.", 503);
    }
    if (typeof durationSeconds === "number" && durationSeconds > MAX_SECONDS) {
      throw new AppError(
        "STT_TOO_LONG",
        `This recording is ${Math.round(durationSeconds)} s long. Sarvam's real-time API accepts up to ${MAX_SECONDS} s; set STT_PROVIDER=groq in .env for longer recordings.`,
        400
      );
    }

    const form = new FormData();
    form.append("file", new Blob([buffer], { type: MIME[extension] ?? "application/octet-stream" }), originalName || `audio.${extension}`);
    form.append("model", MODEL);
    form.append("mode", "codemix");
    form.append("language_code", languageHint?.sttCode ?? "unknown");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    let response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "api-subscription-key": env.SARVAM_API_KEY },
        body: form,
        signal: controller.signal,
      });
    } catch (error) {
      const timeout = controller.signal.aborted || error?.name === "AbortError";
      console.error("[stt:sarvam] request failed", timeout ? "TIMEOUT" : "NETWORK");
      throw new AppError(
        timeout ? "STT_TIMEOUT" : "STT_NETWORK",
        timeout ? "Sarvam took too long to respond." : "Could not reach Sarvam AI. Check your internet connection.",
        timeout ? 504 : 503
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      console.error("[stt:sarvam] HTTP", response.status);
      const body = await response.text().catch(() => "");
      if (response.status === 401 || response.status === 403) {
        throw new AppError("STT_AUTH", "Sarvam rejected the API key. Check SARVAM_API_KEY in .env.", 502);
      }
      if (response.status === 429) {
        throw new AppError("STT_RATE_LIMIT", "Sarvam rate limit reached. Please wait a minute and try again.", 429);
      }
      if (/exceeds the maximum limit/i.test(body)) {
        throw new AppError("STT_TOO_LONG", `Sarvam's real-time API accepts up to ${MAX_SECONDS} seconds of audio.`, 400);
      }
      throw new AppError("STT_FAILED", "Sarvam could not transcribe this recording.", 502);
    }

    const data = await response.json().catch(() => null);
    const text = typeof data?.transcript === "string" ? data.transcript.trim() : "";
    if (!text) throw new AppError("STT_EMPTY", "Sarvam did not return any speech from this recording.", 422);
    const probability = typeof data.language_probability === "number" ? data.language_probability : null;
    return {
      text,
      language: LANGUAGE_NAMES[data.language_code] ?? data.language_code ?? null,
      // language_probability is a language-detection score, not a transcription confidence.
      confidence: null,
      warnings: [
        "Sarvam returns one block of text without speaker labels. Add \"Agent:\" / \"Customer:\" labels while reviewing.",
        ...(probability !== null && probability < 0.6 ? ["Sarvam was unsure which language was spoken."] : []),
      ],
    };
  },
};
