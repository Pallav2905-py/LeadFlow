"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { Bot, CalendarPlus, FileText, KeyRound, Loader2, PhoneCall, RotateCcw, Send, Sparkles, StickyNote, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { LeadCombobox } from "@/components/shared/lead-combobox";
import { CopyButton } from "@/components/shared/copy-button";
import { EmptyState } from "@/components/shared/empty-state";
import { AiNote } from "@/components/shared/ai-note";
import { Badge, LeadStatusBadge, ReadinessBadge } from "@/components/shared/status-badge";
import { useQuickActions } from "@/components/layout/quick-actions";
import { apiFetch } from "@/lib/client-api";
import { formatDate } from "@/lib/format";

const SUGGESTIONS = [
  "Summarize this lead",
  "What objections are still open?",
  "What should I do next?",
  "Draft a follow-up email",
  "Draft a WhatsApp message in Hindi",
  "Draft a WhatsApp message in Marathi",
];

function ContextCard({ context, loading }) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading what LeadFlow knows…
      </p>
    );
  }
  if (!context) return null;
  const items = [
    { icon: PhoneCall, label: "Calls", value: context.calls },
    { icon: FileText, label: "Transcripts", value: context.transcripts },
    { icon: Sparkles, label: "AI analyses", value: context.analyses },
    { icon: CalendarPlus, label: "Pending follow-ups", value: context.followUps },
    { icon: StickyNote, label: "Notes", value: context.notes },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <LeadStatusBadge status={context.lead.status} />
        <ReadinessBadge readiness={context.lead.latestReadiness} />
      </div>
      <ul className="space-y-1.5 text-sm">
        {items.map(({ icon: Icon, label, value }) => (
          <li key={label} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" /> {label}
            </span>
            <span className="font-medium tabular-nums">{value}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Last contacted: {context.lastContactedAt ? formatDate(context.lastContactedAt) : "never"}
      </p>
      {context.calls === 0 && context.notes === 0 && (
        <p className="rounded-md bg-amber-50 px-2.5 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          Very little is recorded for this lead, so answers will be limited.
        </p>
      )}
    </div>
  );
}

function Message({ message, onFollowUp }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-white">{message.content}</div>
      </div>
    );
  }
  const body = message.content.replace(/^\s*Draft:\s*\n?/i, "");
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-ai-soft text-ai">
        <Bot className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 max-w-[85%] space-y-2">
        <div className="prose-chat rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-sm text-slate-800 ring-1 ring-border">
          {message.isDraft && (
            <Badge tone="indigo" className="mb-1">
              Draft – review before sending
            </Badge>
          )}
          <ReactMarkdown skipHtml>{body}</ReactMarkdown>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <CopyButton text={body} variant="ghost" size="xs" label={message.isDraft ? "Copy draft" : "Copy"} ariaLabel="Copy answer" />
          {message.followUp && (
            <Button size="xs" variant="secondary" onClick={() => onFollowUp(message.followUp)}>
              <CalendarPlus /> Create follow-up
            </Button>
          )}
          <AiNote className="ml-1" />
        </div>
      </div>
    </div>
  );
}

/** Chat with LeadFlow AI about one lead. Conversations are kept in the page only (not stored). */
export function AssistantChat({ initialLead, aiConfigured }) {
  const router = useRouter();
  const { openFollowUp } = useQuickActions();
  const [lead, setLead] = useState(initialLead);
  const [context, setContext] = useState(null);
  const [contextLoading, setContextLoading] = useState(Boolean(initialLead));
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    if (!lead?.id) return;
    const controller = new AbortController();
    apiFetch(`/api/ai/assistant/context?leadId=${lead.id}`, { signal: controller.signal })
      .then((data) => setContext(data.context))
      .catch((err) => {
        if (err?.name !== "AbortError") setContext(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setContextLoading(false);
      });
    return () => controller.abort();
  }, [lead?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  function chooseLead(id, option) {
    if (!id || id === lead?.id) return;
    setLead(option ? { id: option.id, name: option.name, company: option.company } : { id });
    setMessages([]);
    setError(null);
    setContext(null);
    setContextLoading(true);
    router.replace(`/assistant?leadId=${id}`, { scroll: false });
  }

  async function send(text) {
    const content = text.trim();
    if (!content || sending || !lead) return;
    const history = [...messages, { role: "user", content }];
    setMessages(history);
    setInput("");
    setSending(true);
    setError(null);
    try {
      const { reply } = await apiFetch("/api/ai/assistant", {
        method: "POST",
        body: { leadId: lead.id, messages: history.slice(-10).map(({ role, content: c }) => ({ role, content: c })) },
      });
      setMessages((list) => [...list, { role: "assistant", content: reply.answer, isDraft: reply.isDraft, followUp: reply.followUp }]);
    } catch (err) {
      setError({ message: err.message, code: err.code, retry: content });
      setMessages((list) => list.slice(0, -1));
      setInput(content);
    } finally {
      setSending(false);
    }
  }

  function createFollowUp(followUp) {
    openFollowUp({
      lead: { id: lead.id, name: lead.name, company: lead.company },
      prefill: { fromAi: true, type: followUp.type, priority: "MEDIUM", dueAt: followUp.dueAt, notes: followUp.notes, callId: "" },
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Card className="h-fit gap-4 px-5 py-5">
        <div className="space-y-1.5">
          <label htmlFor="assistant-lead" className="text-sm font-medium">
            Lead
          </label>
          <LeadCombobox id="assistant-lead" value={lead?.id ?? ""} initialLead={initialLead} onChange={chooseLead} placeholder="Choose a lead" />
        </div>
        {lead ? (
          <>
            <div className="border-t pt-4">
              <p className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">What the assistant knows</p>
              <ContextCard context={context} loading={contextLoading} />
            </div>
            <Button variant="link" size="sm" asChild className="justify-start">
              <Link href={`/leads/${lead.id}`}>
                <UserRound /> Open lead
              </Link>
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Pick a lead to start. The assistant only uses that lead&apos;s data.</p>
        )}
      </Card>

      <Card className="min-h-[560px] gap-0 py-0">
        {!aiConfigured ? (
          <EmptyState
            icon={KeyRound}
            tint="slate"
            title="AI is not configured"
            description="Add an AI API key to the .env file (see the README) and restart the server to use the assistant."
            className="my-auto"
          />
        ) : !lead ? (
          <EmptyState icon={Bot} tint="indigo" title="Choose a lead" description="Then ask for a summary, the next best step, or a draft email or WhatsApp message." className="my-auto" />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
              <p className="truncate text-sm">
                Talking about <span className="font-medium">{lead.name}</span>
                {lead.company && <span className="text-muted-foreground"> · {lead.company}</span>}
              </p>
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                >
                  <RotateCcw /> New conversation
                </Button>
              )}
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto bg-subtle/30 px-5 py-5" aria-live="polite">
              {messages.length === 0 && (
                <div className="space-y-3 py-6 text-center">
                  <Sparkles className="mx-auto size-6 text-ai" aria-hidden="true" />
                  <p className="text-sm text-muted-foreground">Try one of these:</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => send(s)}
                        className="rounded-full bg-white px-3 py-1.5 text-[13px] text-indigo-800 ring-1 ring-indigo-200 transition-colors hover:bg-ai-soft focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <Message key={i} message={m} onFollowUp={createFollowUp} />
              ))}
              {sending && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <Loader2 className="size-4 animate-spin text-ai" /> Thinking…
                </p>
              )}
              {error && (
                <div
                  role="alert"
                  className={
                    error.code === "AI_RATE_LIMIT"
                      ? "flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200"
                      : "flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200"
                  }
                >
                  <span>{error.message}</span>
                  <Button size="xs" variant="secondary" onClick={() => send(error.retry)}>
                    Try again
                  </Button>
                </div>
              )}
              <div ref={endRef} />
            </div>
            <form
              className="space-y-2 border-t px-5 py-4"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <div className="flex items-end gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send(input);
                    }
                  }}
                  rows={2}
                  maxLength={8000}
                  placeholder="Ask about this lead… (Enter to send, Shift+Enter for a new line)"
                  aria-label="Message"
                  className="min-h-[44px] resize-none"
                  disabled={sending}
                />
                <Button type="submit" variant="ai" size="icon" disabled={sending || !input.trim()} aria-label="Send">
                  <Send />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Powered by LeadFlow AI. Conversations are not saved. The assistant cannot send messages or change data.
              </p>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
