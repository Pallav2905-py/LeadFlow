/**
 * Older records (activity entries, stored error messages) may name the AI
 * vendor. Shown text is passed through this so no vendor name appears in the UI.
 */
export function neutralAiText(text) {
  if (typeof text !== "string" || !/gemini/i.test(text)) return text;
  return text
    .replace(/\s*\((?:Google\s+)?Gemini(?:\s*\(experimental\))?\)/gi, " (automatic)")
    .replace(/Google\s+Gemini/gi, "the AI service")
    .replace(/Gemini's/gi, "The AI's")
    .replace(/\bGemini\b/gi, "The AI service");
}
