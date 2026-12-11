import "server-only";
import { z } from "zod";
import { format } from "date-fns";

import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { generateJson, isAiConfigured, notConfiguredError } from "@/lib/llm";
import { buildAssistantSystemInstruction, ASSISTANT_RESPONSE_SCHEMA } from "@/lib/ai/prompts/assistant";
import {
  CALL_LANGUAGES,
  CALL_OUTCOMES,
  FOLLOW_UP_TYPES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PRIORITIES,
  READINESS,
  formatCallId,
  labelOf,
} from "@/constants";
import { getLead } from "@/services/lead.service";
import { dueFromTiming } from "@/lib/ai/next-action";

/** Context sent to the AI is capped so long histories stay within free-tier limits. */
const CONTEXT_CHAR_BUDGET = 24_000;
const TRANSCRIPT_EXCERPT_CHARS = 6_000;

const d = (date) => (date ? format(new Date(date), "d MMM yyyy, h:mm a") : "—");

/**
 * Build the plain-text context for one lead from stored data only.
 * Returns { text, facts } – facts are shown to the user in the context card.
 */
export async function buildLeadContext(user, leadId) {
  const lead = await getLead(user, leadId);
  const [calls, analyses, followUps, notes] = await Promise.all([
    prisma.call.findMany({
      where: { leadId, organizationId: user.organizationId },
      orderBy: { callDate: "desc" },
      take: 8,
      select: {
        id: true,
        callNumber: true,
        callDate: true,
        durationSeconds: true,
        direction: true,
        language: true,
        outcome: true,
        notes: true,
        transcript: { select: { text: true } },
      },
    }),
    prisma.aIAnalysis.findMany({
      where: { leadId, organizationId: user.organizationId, status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        callId: true,
        createdAt: true,
        summary: true,
        customerIntent: true,
        leadReadiness: true,
        readinessScore: true,
        requirements: true,
        objections: true,
        suggestedNextAction: true,
      },
    }),
    prisma.followUp.findMany({
      where: { leadId, organizationId: user.organizationId },
      orderBy: { dueAt: "desc" },
      take: 8,
      select: { dueAt: true, type: true, priority: true, status: true, notes: true, completionNote: true },
    }),
    prisma.activity.findMany({
      where: { leadId, organizationId: user.organizationId, type: "NOTE_ADDED" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { createdAt: true, metadata: true },
    }),
  ]);

  const callNumberOf = Object.fromEntries(calls.map((c) => [c.id, formatCallId(c.callNumber)]));
  const sections = [];

  sections.push(
    [
      "## Lead",
      `Name: ${lead.name}`,
      lead.company && `Company: ${lead.company}`,
      lead.location && `Location: ${lead.location}`,
      `Status: ${labelOf(LEAD_STATUSES, lead.status)}`,
      `Source: ${labelOf(LEAD_SOURCES, lead.source)}`,
      lead.productInterest && `Product interest: ${lead.productInterest}`,
      `Assigned to: ${lead.assignedTo?.name ?? "Unassigned"}`,
      `Created: ${d(lead.createdAt)}`,
      `Last contacted: ${d(lead.lastContactedAt)}`,
      lead.latestReadiness &&
        `Latest AI readiness: ${labelOf(READINESS, lead.latestReadiness)}${lead.latestReadinessScore != null ? ` (${lead.latestReadinessScore}/100)` : ""}`,
      lead.notes && `Lead notes: ${lead.notes}`,
    ]
      .filter(Boolean)
      .join("\n")
  );

  if (notes.length) {
    sections.push(
      ["## Notes (newest first)", ...notes.map((n) => `- ${d(n.createdAt)}: ${String(n.metadata?.note ?? "").slice(0, 600)}`)].join("\n")
    );
  }

  sections.push(
    calls.length
      ? [
          "## Calls (newest first)",
          ...calls.map((c) =>
            [
              `- ${formatCallId(c.callNumber)} on ${d(c.callDate)}, ${c.direction.toLowerCase()}, ${labelOf(CALL_LANGUAGES, c.language)}, outcome: ${labelOf(CALL_OUTCOMES, c.outcome)}`,
              c.notes && `  Notes: ${c.notes.slice(0, 600)}`,
              `  Transcript: ${c.transcript ? "available" : "none"}`,
            ]
              .filter(Boolean)
              .join("\n")
          ),
        ].join("\n")
      : "## Calls\nNo calls have been logged for this lead."
  );

  if (analyses.length) {
    sections.push(
      [
        "## AI call analyses (newest first; machine-generated, may contain errors)",
        ...analyses.map((a) => {
          const objections = (Array.isArray(a.objections) ? a.objections : [])
            .map((o) => `${o.type}${o.resolved_in_call ? " (resolved)" : ""}: ${o.detail}`)
            .join("; ");
          const requirements = (Array.isArray(a.requirements) ? a.requirements : []).map((r) => r.detail).join("; ");
          return [
            `- ${callNumberOf[a.callId] ?? "Call"} analyzed ${d(a.createdAt)}: intent ${a.customerIntent}, readiness ${labelOf(READINESS, a.leadReadiness)}${a.readinessScore != null ? ` (${a.readinessScore})` : ""}`,
            `  Summary: ${a.summary}`,
            requirements && `  Requirements: ${requirements}`,
            objections && `  Objections: ${objections}`,
            a.suggestedNextAction?.action && `  Suggested next action: ${a.suggestedNextAction.action} – ${a.suggestedNextAction.detail ?? ""}`,
          ]
            .filter(Boolean)
            .join("\n");
        }),
      ].join("\n")
    );
  }

  sections.push(
    followUps.length
      ? [
          "## Follow-ups",
          ...followUps.map(
            (f) =>
              `- ${labelOf(FOLLOW_UP_TYPES, f.type)} due ${d(f.dueAt)}, ${labelOf(PRIORITIES, f.priority)} priority, ${f.status.toLowerCase()}${f.notes ? ` – ${f.notes.slice(0, 300)}` : ""}${f.completionNote ? ` (outcome: ${f.completionNote.slice(0, 300)})` : ""}`
          ),
        ].join("\n")
      : "## Follow-ups\nNone scheduled."
  );

  const latestWithTranscript = calls.find((c) => c.transcript?.text);
  let text = sections.join("\n\n");
  if (latestWithTranscript) {
    const room = Math.max(0, Math.min(TRANSCRIPT_EXCERPT_CHARS, CONTEXT_CHAR_BUDGET - text.length - 200));
    if (room > 500) {
      const full = latestWithTranscript.transcript.text;
      const excerpt = full.length > room ? `${full.slice(0, room)}\n[…transcript truncated]` : full;
      text += `\n\n## Latest transcript (${formatCallId(latestWithTranscript.callNumber)})\n${excerpt}`;
    }
  }
  if (text.length > CONTEXT_CHAR_BUDGET) text = `${text.slice(0, CONTEXT_CHAR_BUDGET)}\n[…context truncated]`;

  return {
    text,
    facts: {
      lead: { id: lead.id, name: lead.name, company: lead.company, status: lead.status, latestReadiness: lead.latestReadiness, latestReadinessScore: lead.latestReadinessScore },
      calls: calls.length,
      transcripts: calls.filter((c) => c.transcript).length,
      analyses: analyses.length,
      followUps: followUps.filter((f) => f.status === "PENDING").length,
      notes: notes.length,
      lastContactedAt: lead.lastContactedAt,
    },
  };
}

const replySchema = z.object({
  answer_markdown: z.string().trim().min(1).max(12_000),
  is_draft: z.boolean().catch(false).default(false),
  recommends_follow_up: z.boolean().catch(false).default(false),
  follow_up: z
    .object({
      type: z.enum(["CALL", "EMAIL", "MEETING", "WHATSAPP", "OTHER"]).catch("CALL"),
      timing: z.string().trim().max(200).nullable().optional().catch(null),
      notes: z.string().trim().max(1000).catch("").default(""),
    })
    .nullable()
    .optional()
    .catch(null),
});

/** Ask the assistant a question about one lead (user-triggered only). */
export async function askAssistant(user, { leadId, messages }) {
  if (!isAiConfigured()) throw notConfiguredError();
  enforceRateLimit(`ai:${user.id}`, LIMITS.ai.limit, LIMITS.ai.windowMs, "You are sending AI requests too quickly. Please wait a minute.");

  const context = await buildLeadContext(user, leadId);
  const history = messages.slice(-10).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const { data } = await generateJson({
    systemInstruction: buildAssistantSystemInstruction(context.text),
    contents: history,
    responseSchema: ASSISTANT_RESPONSE_SCHEMA,
    temperature: Math.max(env.GEMINI_TEMPERATURE, 0.4),
    timeoutMs: 60_000,
  });
  const parsed = replySchema.safeParse(data);
  if (!parsed.success) {
    throw new AppError("AI_INVALID_JSON", "The assistant returned an answer in an unexpected format. Please try again.", 502);
  }
  const reply = parsed.data;
  const followUp =
    reply.recommends_follow_up && reply.follow_up
      ? {
          type: reply.follow_up.type,
          notes: reply.follow_up.notes,
          dueAt: dueFromTiming(reply.follow_up.timing).toISOString(),
          timing: reply.follow_up.timing ?? null,
        }
      : null;
  return {
    answer: reply.answer_markdown,
    isDraft: reply.is_draft,
    followUp,
  };
}
