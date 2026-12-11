import "server-only";
import { env, isAiConfigured, isGeminiConfigured, isGroqConfigured, isRaCmfConfigured } from "@/lib/env";
import { getSttStatus } from "@/services/stt";
import { ANALYSIS_PROMPT_VERSION } from "@/lib/ai/prompts/analysis";

/**
 * AI / integration status for Settings and feature gating.
 * No secrets, and no vendor or model names (they are never shown in the UI).
 */
export function getAiStatus() {
  return {
    ai: {
      configured: isAiConfigured(),
      primaryConfigured: isGeminiConfigured(),
      backupConfigured: isGroqConfigured(),
      promptVersion: ANALYSIS_PROMPT_VERSION,
      simulateRateLimit: env.GEMINI_SIMULATE_RATE_LIMIT === "true",
    },
    stt: getSttStatus(),
    raCmf: { configured: isRaCmfConfigured() },
    limits: { maxRecordingMb: env.MAX_RECORDING_MB, maxImportMb: env.MAX_IMPORT_MB },
  };
}
