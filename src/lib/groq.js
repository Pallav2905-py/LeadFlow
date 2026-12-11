import "server-only";
import { env, isGroqConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { aiError, codeForFailure, notConfiguredError, stripFences } from "@/lib/ai/errors";

/**
 * Groq (OpenAI-compatible REST API, called with fetch).
 *
 * - Chat completions: backup engine for conversation analysis and the assistant
 *   (used through @/lib/llm), and speaker labelling of transcripts.
 * - Audio transcriptions: fast Whisper speech-to-text.
 *
 * Server-side only; the key is sent only in the Authorization header and is
 * never logged. Failures become provider-neutral AI errors.
 */

const DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";
const baseUrl = () => (env.GROQ_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");

function authHeaders() {
  if (!isGroqConfigured()) throw notConfiguredError();
  return { Authorization: `Bearer ${env.GROQ_API_KEY}` };
}

async function request(path, { body, headers = {}, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: { ...authHeaders(), ...headers },
      body,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const code = codeForFailure({ text: String(error?.cause?.code ?? error?.message ?? ""), timedOut: controller.signal.aborted });
    console.error("[ai:backup] request failed", code);
    throw aiError(code);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  if (!response.ok) {
    let message = "";
    try {
      message = JSON.parse(text)?.error?.message ?? "";
    } catch {
      message = "";
    }
    const code = codeForFailure({ status: response.status, text: message });
    console.error("[ai:backup] request failed", code, { status: response.status });
    throw aiError(code);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw aiError("AI_ERROR");
  }
}

/* ───────────────────────────── chat (JSON) ───────────────────────────── */

const TYPE_MAP = { STRING: "string", NUMBER: "number", INTEGER: "integer", BOOLEAN: "boolean", ARRAY: "array", OBJECT: "object" };

/** Convert the structured-output schema used by the primary engine into plain JSON Schema. */
export function toJsonSchema(schema) {
  if (!schema || typeof schema !== "object") return schema;
  const out = {};
  const type = TYPE_MAP[String(schema.type).toUpperCase()] ?? schema.type;
  if (type) out.type = schema.nullable ? [type, "null"] : type;
  if (schema.description) out.description = schema.description;
  if (schema.enum) out.enum = schema.enum;
  if (schema.minimum !== undefined) out.minimum = schema.minimum;
  if (schema.maximum !== undefined) out.maximum = schema.maximum;
  if (schema.items) out.items = toJsonSchema(schema.items);
  if (schema.properties) {
    out.properties = Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, toJsonSchema(v)]));
    out.additionalProperties = false;
  }
  if (schema.required) out.required = schema.required;
  return out;
}

/** Convert primary-engine style contents (string or [{ role, parts: [{ text }] }]) into chat messages. */
function toMessages(contents) {
  if (typeof contents === "string") return [{ role: "user", content: contents }];
  return (contents ?? []).map((item) => ({
    role: item.role === "model" || item.role === "assistant" ? "assistant" : "user",
    content: (item.parts ?? [])
      .map((part) => part.text ?? "")
      .filter(Boolean)
      .join("\n"),
  }));
}

const isReasoningModel = (model) => /gpt-oss|qwen3/i.test(model);

/**
 * Chat completion returning text (and parsed JSON when a schema is given).
 * Same option shape as the primary engine so @/lib/llm can switch transparently.
 */
export async function groqChat({
  contents,
  systemInstruction,
  responseSchema,
  temperature,
  maxOutputTokens,
  timeoutMs = 60_000,
  reasoningEffort,
  model = env.GROQ_MODEL,
}) {
  let system = systemInstruction ?? "";
  if (responseSchema) {
    system +=
      "\n\nRespond with ONE JSON object only (no markdown, no prose) that matches this JSON Schema exactly:\n" +
      JSON.stringify(toJsonSchema(responseSchema));
  }
  const messages = [...(system.trim() ? [{ role: "system", content: system.trim() }] : []), ...toMessages(contents)];
  const body = {
    model,
    messages,
    ...(temperature !== undefined ? { temperature } : {}),
    ...(maxOutputTokens ? { max_completion_tokens: maxOutputTokens } : {}),
    ...(responseSchema ? { response_format: { type: "json_object" } } : {}),
    ...(isReasoningModel(model) ? { reasoning_effort: reasoningEffort ?? "medium" } : {}),
  };

  const data = await request("/chat/completions", {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    timeoutMs,
  });
  const text = data?.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw aiError("AI_EMPTY");
  return { text, finishReason: data?.choices?.[0]?.finish_reason, model };
}

export async function groqChatJson(options) {
  const result = await groqChat(options);
  try {
    return { ...result, data: JSON.parse(stripFences(result.text)) };
  } catch {
    throw aiError("AI_INVALID_JSON");
  }
}

/* ─────────────────────────── speech-to-text ─────────────────────────── */

/**
 * Whisper transcription. Returns { text, language, segments: [{ start, end, text }] }.
 * @param {{ buffer: Buffer, fileName: string, mimeType: string, language?: string|null, prompt?: string, timeoutMs?: number }} options
 */
export async function groqTranscribe({ buffer, fileName, mimeType, language, prompt, timeoutMs = 120_000 }) {
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), fileName);
  form.append("model", env.GROQ_STT_MODEL);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  if (language) form.append("language", language);
  if (prompt) form.append("prompt", prompt);

  const data = await request("/audio/transcriptions", { body: form, timeoutMs });
  const segments = Array.isArray(data?.segments)
    ? data.segments
        .map((s) => ({ start: Number(s.start) || 0, end: Number(s.end) || 0, text: String(s.text ?? "").trim() }))
        .filter((s) => s.text)
    : [];
  return { text: String(data?.text ?? "").trim(), language: data?.language ?? null, segments };
}
