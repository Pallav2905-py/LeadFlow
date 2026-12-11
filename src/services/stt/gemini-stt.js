import "server-only";
import { createPartFromUri } from "@google/genai";
import { isGeminiConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { generateJson, getGeminiClient } from "@/lib/gemini";
import { buildTranscriptionPrompt, TRANSCRIPTION_RESPONSE_SCHEMA } from "@/lib/ai/prompts/transcription";

/**
 * Transcription with the primary AI engine's (Gemini) audio understanding.
 * Slower than the Whisper provider; used when that one is unavailable.
 * Gemini is a general multimodal model, not a dedicated multilingual ASR
 * system: results must be reviewed and corrected by a person.
 *
 * Audio up to ~14 MB is sent inline (base64 grows it by a third and the
 * request limit is 20 MB); larger files go through the Gemini Files API and
 * are deleted from Google's side right after use.
 */
const INLINE_LIMIT_BYTES = 14 * 1024 * 1024;

const GEMINI_AUDIO_MIME = {
  mp3: "audio/mp3",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/aac",
};

async function waitUntilActive(ai, file) {
  let current = file;
  for (let i = 0; i < 10 && current.state === "PROCESSING"; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    current = await ai.files.get({ name: current.name });
  }
  if (current.state === "FAILED") {
    throw new AppError("STT_FAILED", "The speech service could not process this audio file.", 502);
  }
  return current;
}

export const geminiSttProvider = {
  id: "gemini",
  label: "Automatic transcription",
  source: "STT_GEMINI",
  notes:
    "Automatic speech recognition. Review the transcript and correct any recognition errors.",
  isConfigured: isGeminiConfigured,
  setupHint: "add an AI API key to .env and restart the server.",

  async transcribe({ filePath, buffer, extension, sizeBytes, languageHint }) {
    const mimeType = GEMINI_AUDIO_MIME[extension] ?? "audio/mp3";
    const ai = getGeminiClient();
    let uploaded = null;
    let audioPart;
    try {
      if (sizeBytes <= INLINE_LIMIT_BYTES) {
        audioPart = { inlineData: { mimeType, data: buffer.toString("base64") } };
      } else {
        try {
          uploaded = await ai.files.upload({ file: filePath, config: { mimeType } });
          uploaded = await waitUntilActive(ai, uploaded);
        } catch (error) {
          if (error instanceof AppError) throw error;
          console.error("[stt:primary] file upload failed");
          throw new AppError("STT_FAILED", "Could not send the recording to the speech service. Please try again.", 502);
        }
        audioPart = createPartFromUri(uploaded.uri, uploaded.mimeType ?? mimeType);
      }

      const { data } = await generateJson({
        contents: [{ role: "user", parts: [audioPart, { text: buildTranscriptionPrompt(languageHint) }] }],
        responseSchema: TRANSCRIPTION_RESPONSE_SCHEMA,
        temperature: 0,
        timeoutMs: 180_000,
      });
      const text = typeof data?.text === "string" ? data.text.trim() : "";
      if (!text) throw new AppError("STT_EMPTY", "No speech was recognised in this recording.", 422);
      return {
        text,
        language: typeof data.detected_language === "string" ? data.detected_language : null,
        confidence: null,
        warnings: [],
      };
    } finally {
      if (uploaded?.name) {
        ai.files.delete({ name: uploaded.name }).catch(() => {});
      }
    }
  },
};
