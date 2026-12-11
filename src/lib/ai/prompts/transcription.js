import { Type } from "@google/genai";

/**
 * Experimental Gemini transcription prompt (separate from conversation analysis).
 * Gemini is NOT a dedicated multilingual ASR system; results are labelled
 * "Experimental transcript – please review".
 */
export const TRANSCRIPTION_PROMPT_VERSION = "v1";

export function buildTranscriptionPrompt(languageHint) {
  return `Transcribe this sales phone call VERBATIM.

Rules:
- Write exactly what is said, in the original language(s). Do NOT translate and do NOT summarize.
- Use Devanagari script for Hindi and Marathi speech and Latin script for English speech.
  For code-switched speech, keep each word in the script of its language.
- When speakers can be distinguished, start each turn on a new line with "Agent:" or "Customer:".
  If you cannot tell who is speaking, use "Speaker 1:", "Speaker 2:".
- Mark unclear audio as [inaudible]. Do not invent words.
- Language hint from the sales rep (may be wrong): ${languageHint ?? "unknown"}.

Return JSON with:
- "text": the full transcript
- "detected_language": one of English, Hindi, Marathi, Hindi-English, Marathi-English, Other, Unknown`;
}

export const TRANSCRIPTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    text: { type: Type.STRING },
    detected_language: {
      type: Type.STRING,
      enum: ["English", "Hindi", "Marathi", "Hindi-English", "Marathi-English", "Other", "Unknown"],
    },
  },
  required: ["text", "detected_language"],
};
