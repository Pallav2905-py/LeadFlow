"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BarChart3, Download, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { apiFetch } from "@/lib/client-api";
import { formatNumber } from "@/lib/format";

export function DataSettings({ summary, isAdmin }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);

  async function removeSample() {
    try {
      const { deletedLeads } = await apiFetch("/api/sample-data", { method: "DELETE" });
      toast.success(`Removed ${deletedLeads} sample lead(s) and their calls, transcripts and follow-ups`);
      router.refresh();
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  const stats = [
    ["Leads", summary.leads],
    ["Calls", summary.calls],
    ["Recordings", summary.recordings],
    ["Transcripts", summary.transcripts],
    ["AI analyses", summary.analyses],
    ["Follow-ups", summary.followUps],
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="gap-4 px-5 py-5">
        <h2 className="text-base font-semibold">Stored data</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-lg border bg-white px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" asChild>
            <a href="/api/leads/export" download>
              <Download /> Export leads (CSV)
            </a>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/analytics">
              <BarChart3 /> Analytics &amp; CSV reports
            </Link>
          </Button>
        </div>
      </Card>

      <Card className="gap-4 px-5 py-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ShieldCheck className="size-4 text-green-700" aria-hidden="true" /> How data is handled
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li>Data is stored in your MongoDB database and separated by organization.</li>
          <li>Recordings are stored privately on this server (outside the public folder) and streamed only to signed-in users who can access the lead.</li>
          <li>A recording can only be uploaded after confirming the customer agreed to recording and analysis.</li>
          <li>Recordings are sent to the speech-recognition service for automatic transcription. Transcript text is sent to LeadFlow AI only when someone clicks Analyze or asks the assistant.</li>
          <li>AI never changes lead status, deletes data or contacts customers. Every AI output is labelled and can be reviewed.</li>
          <li>Server logs contain IDs and error codes only – no transcripts, personal data or API keys.</li>
        </ul>
      </Card>

      {isAdmin && (
        <Card className="gap-3 px-5 py-5 xl:col-span-2">
          <h2 className="text-base font-semibold">Sample data</h2>
          <p className="text-sm text-muted-foreground">
            {summary.sampleLeads > 0
              ? `${summary.sampleLeads} sample lead(s) marked “[Sample]” were added by the seed script. Remove them before using LeadFlow with real customers.`
              : "No sample data in this organization."}
          </p>
          <div>
            <Button variant="destructive" disabled={summary.sampleLeads === 0} onClick={() => setConfirm(true)}>
              <Trash2 /> Remove sample data
            </Button>
          </div>
        </Card>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove all sample data?"
        description="Deletes every “[Sample]” lead with its calls, transcripts, analyses, follow-ups and activity. Your own data is not touched."
        confirmLabel="Remove sample data"
        onConfirm={removeSample}
      />
    </div>
  );
}
