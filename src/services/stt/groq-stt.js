import "server-only";
import { z } from "zod";
import { env, isGroqConfigured, isAiConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { groqTranscribe } from "@/lib/groq";
import { generateJson } from "@/lib/llm";

/**
 * Fast speech-to-text with Whisper large-v3 on Groq (seconds for a full call),
 * followed by a quick AI pass that labels each segment as Agent or Customer.
 * The labelling step never changes the recognised words; if it fails, the
 * transcript is kept without speaker labels.
 */

/**
 * Style prompts: Whisper treats the prompt as text spoken just before the audio,
 * so they must NOT look like a call opening (that makes Whisper skip the real
 * greeting). A mixed-script sentence keeps Hindi/Marathi in Devanagari and
 * English words in Latin script, also when the language is auto-detected.
 */
const STYLE_PROMPTS = {
  hi: "Okay, तो price और demo के बारे में बात करते हैं, WhatsApp पर details भेज दीजिए।",
  mr: "Okay, तर price आणि demo बद्दल बोलूया, WhatsApp वर details पाठवा.",
  en: "CRM, WhatsApp, price, demo, discount, plan, budget, follow-up.",
};

const MAX_LABELLED_SEGMENTS = 400;

const DEVANAGARI = /[ऀ-ॿ]/g;
const LATIN_WORD = /\b[A-Za-z]{2,}\b/g;

/** Map Whisper's detected language (+ script mix) to LeadFlow's language labels. */
function languageLabel(whisperLanguage, text) {
  const devanagari = (text.match(DEVANAGARI) ?? []).length;
  const latinWords = (text.match(LATIN_WORD) ?? []).length;
  const words = Math.max(1, text.split(/\s+/).length);
  const mixed = devanagari > 0 && latinWords / words > 0.08;
  const lang = String(whisperLanguage ?? "").toLowerCase();
  if (lang.startsWith("mar") || lang === "mr") return mixed ? "Marathi-English" : "Marathi";
  if (lang.startsWith("hi")) return mixed ? "Hindi-English" : "Hindi";
  if (lang.startsWith("en")) return devanagari > 20 ? "Hindi-English" : "English";
  return lang ? "Other" : null;
}

/** Accept "Agent", "agent", { speaker: "Agent" }, … – models vary in how they phrase the list. */
const speakerValue = z.preprocess((value) => {
  const raw = typeof value === "string" ? value : value?.speaker ?? value?.label ?? value?.role ?? "";
  const text = String(raw).trim().toLowerCase();
  if (text.startsWith("agent") || text.startsWith("sales") || text === "rep") return "Agent";
  if (text.startsWith("customer") || text.startsWith("client") || text.startsWith("prospect")) return "Customer";
  return raw;
}, z.enum(["Agent", "Customer"]));

const labelSchema = z.object({ speakers: z.array(speakerValue) });

const LABEL_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    speakers: { type: "ARRAY", items: { type: "STRING", enum: ["Agent", "Customer"] } },
  },
  required: ["speakers"],
};

/** Ask the AI who speaks in each segment. Returns null when labelling is not possible. */
async function labelSpeakers(segments) {
  if (!isAiConfigured() || segments.length < 2 || segments.length > MAX_LABELLED_SEGMENTS) return null;
  const numbered = segments.map((s, i) => `${i + 1}. ${s.text}`).join("\n");
  try {
    const { data } = await generateJson({
      prefer: "fast",
      systemInstruction:
        "You label speakers in transcripts of sales phone calls between a company's sales agent and a customer. " +
        "The agent represents the company (introduces themselves, explains products, prices and next steps). " +
        "The customer is the prospect (asks questions, states needs, objections and decisions). " +
        "Use the meaning and the turn-taking of the conversation. Never rewrite the text.",
      contents:
        `The call below is split into ${segments.length} consecutive segments (Hindi, Marathi, English or code-mixed).\n` +
        `Return JSON {"speakers": [...]} with exactly ${segments.length} entries, each "Agent" or "Customer", in segment order.\n\n` +
        numbered,
      responseSchema: LABEL_RESPONSE_SCHEMA,
      temperature: 0,
      reasoningEffort: "low",
      // Fastest available model; a slow answer is not worth waiting for.
      model: env.GROQ_FAST_MODEL,
      timeoutMs: 15_000,
    });
    const parsed = labelSchema.safeParse(data);
    if (!parsed.success || parsed.data.speakers.length !== segments.length) return null;
    return parsed.data.speakers;
  } catch (error) {
    console.warn("[stt:fast] speaker labelling skipped", error?.code ?? "UNKNOWN");
    return null;
  }
}

/** Join segments into "Agent: …" / "Customer: …" turns (consecutive segments of one speaker are merged). */
function formatTurns(segments, speakers) {
  if (!speakers) return segments.map((s) => s.text).join("\n");
  const turns = [];
  segments.forEach((segment, i) => {
    const last = turns[turns.length - 1];
    if (last && last.speaker === speakers[i]) last.text += ` ${segment.text}`;
    else turns.push({ speaker: speakers[i], text: segment.text });
  });
  return turns.map((t) => `${t.speaker}: ${t.text}`).join("\n");
}

export const groqSttProvider = {
  id: "groq",
  label: "Automatic transcription",
  source: "STT_GROQ",
  notes: "Automatic speech recognition with speaker labelling. Review the transcript and correct any recognition errors.",
  isConfigured: isGroqConfigured,
  setupHint: "add GROQ_API_KEY to .env and restart the server.",

  async transcribe({ buffer, extension, mimeType, languageHint }) {
    const language = languageHint?.sttCode ? languageHint.sttCode.split("-")[0] : null;
    const result = await groqTranscribe({
      buffer,
      fileName: `recording.${extension}`,
      mimeType: mimeType ?? `audio/${extension === "mp3" ? "mpeg" : extension}`,
      language,
      // Unknown language: auto-detect, with the Hindi-English style prompt.
      prompt: STYLE_PROMPTS[language] ?? STYLE_PROMPTS.hi,
    });
    const segments = result.segments.length ? result.segments : result.text ? [{ start: 0, end: 0, text: result.text }] : [];
    if (!segments.length) throw new AppError("STT_EMPTY", "No speech was recognised in this recording.", 422);

    const speakers = await labelSpeakers(segments);
    const text = formatTurns(segments, speakers);
    return {
      text,
      language: languageLabel(result.language, text),
      confidence: null,
      warnings: speakers ? [] : ["Speaker labels could not be added automatically."],
    };
  },
};
