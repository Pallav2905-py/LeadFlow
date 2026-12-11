"use client";

import { RelativeTime } from "@/components/shared/relative-time";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { apiFetch } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACTIVITY_STYLE } from "@/components/leads/activity-style";
import { neutralAiText } from "@/lib/neutral-text";


function AddNote({ leadId }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!text.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/api/leads/${leadId}/notes`, { method: "POST", body: { text } });
      setText("");
      toast.success("Note added");
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border bg-white p-3 focus-within:ring-2 focus-within:ring-ring/40">
      <label htmlFor="new-note" className="sr-only">
        Add a note
      </label>
      <Textarea
        id="new-note"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={4000}
        placeholder="Add a note about this lead…"
        className="resize-none border-0 p-0 shadow-none focus-visible:ring-0"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") save();
        }}
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Ctrl + Enter to save</span>
        <Button size="sm" onClick={save} disabled={saving || !text.trim()}>
          {saving && <Loader2 className="animate-spin" />} Add note
        </Button>
      </div>
    </div>
  );
}

/** Chronological, icon-coded history of a lead, newest first. */
export function ActivityTimeline({ leadId, activities, showAddNote = true }) {
  return (
    <div className="space-y-5">
      {showAddNote && <AddNote leadId={leadId} />}
      {activities.length === 0 ? (
        <EmptyState compact icon={StickyNote} tint="slate" title="No activity yet" description="Calls, notes, analyses and follow-ups will appear here." />
      ) : (
        <ol className="relative space-y-5">
          <span className="absolute top-2 bottom-2 left-4 w-px bg-border" aria-hidden="true" />
          {activities.map((a) => {
            const style = ACTIVITY_STYLE[a.type] ?? ACTIVITY_STYLE.LEAD_UPDATED;
            const Icon = style.icon;
            const callId = a.metadata?.callId;
            return (
              <li key={a.id} className="relative flex gap-3">
                <span className={cn("relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white", style.tint)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-sm text-foreground">
                    {neutralAiText(a.description)}
                    {callId && a.type !== "NOTE_ADDED" && (
                      <>
                        {" · "}
                        <Link href={`/calls/${callId}`} className="font-medium text-primary hover:underline">
                          View call
                        </Link>
                      </>
                    )}
                  </p>
                  {a.type === "NOTE_ADDED" && a.metadata?.note && (
                    <p className="mt-1.5 rounded-lg bg-amber-50/60 px-3 py-2 text-sm whitespace-pre-wrap text-slate-700 ring-1 ring-amber-100">
                      {a.metadata.note}
                    </p>
                  )}
                  {a.type === "FOLLOW_UP_COMPLETED" && a.metadata?.note && (
                    <p className="mt-1 text-[13px] text-slate-600">Outcome: {a.metadata.note}</p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground" title={formatDateTime(a.createdAt)}>
                    {a.user?.name ? `${a.user.name} · ` : ""}
                    <RelativeTime value={a.createdAt} />
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
