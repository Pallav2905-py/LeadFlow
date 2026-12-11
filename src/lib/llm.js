import "server-only";
import { isGeminiConfigured, isGroqConfigured, isAiConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { FAILOVER_CODES, notConfiguredError } from "@/lib/ai/errors";
import * as primary from "@/lib/gemini";
import { groqChat, groqChatJson } from "@/lib/groq";

/**
 * LeadFlow AI: one entry point for text generation with automatic failover.
 *
 * Order (default): primary engine (Gemini, incl. its fallback model) → backup
 * engine (Groq). With prefer: "fast" the order is reversed (used for small,
 * latency-sensitive jobs such as speaker labelling).
 *
 * A failover happens only for infrastructure errors (quota, timeout, outage,
 * auth, missing model); bad output is handled by the caller (e.g. repair retry).
 * Results carry `engine: "primary" | "backup"`; nothing user-facing names a vendor.
 */

const ENGINES = {
  primary: {
    configured: isGeminiConfigured,
    text: (options) => primary.generateContent(options),
    json: (options) => primary.generateJson(options),
  },
  backup: {
    configured: isGroqConfigured,
    text: (options) => groqChat(options),
    json: (options) => groqChatJson(options),
  },
};

function engineOrder(prefer) {
  const order = prefer === "fast" ? ["backup", "primary"] : ["primary", "backup"];
  return order.filter((name) => ENGINES[name].configured());
}

async function run(kind, { prefer, ...options }) {
  const order = engineOrder(prefer);
  if (!order.length) throw notConfiguredError();
  let lastError;
  for (const [index, name] of order.entries()) {
    try {
      const result = await ENGINES[name][kind](options);
      return { ...result, engine: name };
    } catch (error) {
      lastError = error;
      const canFailOver = error instanceof AppError && FAILOVER_CODES.includes(error.code) && index < order.length - 1;
      if (!canFailOver) throw error;
      console.warn(`[ai] ${name} engine failed (${error.code}); switching to ${order[index + 1]} engine`);
    }
  }
  throw lastError;
}

/** Text generation with failover. Options: contents, systemInstruction, temperature, timeoutMs, prefer. */
export const generateText = (options) => run("text", options);

/** JSON generation with failover. Options as generateText plus responseSchema. */
export const generateJson = (options) => run("json", options);

export { isAiConfigured, notConfiguredError };

/** Connection test for Settings: one tiny request to every configured engine. */
export async function testAiConnection() {
  const results = [];
  for (const name of ["primary", "backup"]) {
    if (!ENGINES[name].configured()) {
      results.push({ engine: name, configured: false, ok: false });
      continue;
    }
    const started = Date.now();
    try {
      await ENGINES[name].text({ contents: "Reply with exactly the word OK.", timeoutMs: 30_000, reasoningEffort: "low" });
      results.push({ engine: name, configured: true, ok: true, latencyMs: Date.now() - started });
    } catch (error) {
      results.push({ engine: name, configured: true, ok: false, code: error?.code ?? "AI_ERROR", message: error?.message ?? "Failed" });
    }
  }
  return { ok: results.some((r) => r.ok), engines: results };
}
