"use client";

import { useState } from "react";
import { CheckCircle2, CircleDashed, Loader2, PlugZap, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/client-api";

function Status({ ok, okLabel = "Configured", offLabel = "Not configured" }) {
  return ok ? (
    <Badge tone="green" icon={CheckCircle2}>
      {okLabel}
    </Badge>
  ) : (
    <Badge tone="gray" icon={CircleDashed}>
      {offLabel}
    </Badge>
  );
}

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

const code = "rounded bg-subtle px-1 py-0.5 text-xs";

export function AiSettings({ status, isAdmin }) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  async function test() {
    setTesting(true);
    setResult(null);
    try {
      const { result: r } = await apiFetch("/api/ai/health", { method: "POST" });
      const describe = (e) =>
        !e.configured ? null : e.ok ? `${e.engine === "primary" ? "Primary" : "Backup"} engine connected (${(e.latencyMs / 1000).toFixed(1)} s)` : `${e.engine === "primary" ? "Primary" : "Backup"} engine failed: ${e.message}`;
      setResult({ ok: r.ok, message: r.engines.map(describe).filter(Boolean).join(" · ") || "No AI engine is configured." });
    } catch (error) {
      setResult({ ok: false, message: error.message, code: error.code });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="gap-4 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">LeadFlow AI</h2>
          <Status ok={status.ai.configured} />
        </div>
        <p className="text-sm text-muted-foreground">
          Powers conversation analysis and the AI assistant (only when someone clicks a button). If the primary engine is busy or unavailable,
          requests switch to the backup engine automatically. API keys stay on the server.
        </p>
        <dl className="divide-y">
          <Row label="Primary engine">
            <Status ok={status.ai.primaryConfigured} />
          </Row>
          <Row label="Backup engine">
            <Status ok={status.ai.backupConfigured} />
          </Row>
          <Row label="Analysis prompt version">{status.ai.promptVersion}</Row>
          {status.ai.simulateRateLimit && (
            <Row label="Testing mode">
              <Badge tone="amber">Primary-engine rate-limit simulation is on</Badge>
            </Row>
          )}
        </dl>
        {!status.ai.configured && (
          <p className="rounded-lg bg-subtle/60 px-4 py-3 text-sm text-slate-700">
            Add the AI API keys to <code className={code}>.env</code> as described in the README, then restart the server.
          </p>
        )}
        {isAdmin ? (
          <div className="space-y-2">
            <Button variant="secondary" onClick={test} disabled={testing || !status.ai.configured}>
              {testing ? <Loader2 className="animate-spin" /> : <PlugZap />} Test AI connection
            </Button>
            {result && (
              <p role="status" className={result.ok ? "flex items-center gap-2 text-sm text-green-700" : "flex items-center gap-2 text-sm text-red-700"}>
                {result.ok ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
                {result.message}
              </p>
            )}
            <p className="text-xs text-muted-foreground">Sends one very small request to each configured engine.</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Only admins can run the connection test.</p>
        )}
      </Card>

      <Card className="gap-4 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Speech recognition</h2>
          <Status ok={status.stt.configured} okLabel="Automatic" />
        </div>
        <p className="text-sm text-muted-foreground">
          Every uploaded recording is transcribed automatically, with Agent / Customer speaker labels. Transcripts cannot be typed or pasted;
          reps can correct recognition errors afterwards.
        </p>
        <dl className="divide-y">
          <Row label="Speed">{status.stt.fast ? "Fast (a few seconds per call)" : "Standard (up to a minute per call)"}</Row>
          <Row label="Backup engine">
            <Status ok={status.stt.hasBackup} />
          </Row>
          <Row label="Languages">English, Hindi, Marathi and code-mixed speech</Row>
        </dl>
        {!status.stt.configured && status.stt.setupHint && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            Not configured: {status.stt.setupHint}
          </p>
        )}
      </Card>

      <Card className="gap-4 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">RA-CMF research model</h2>
          <Status ok={status.raCmf.configured} offLabel="Not connected" />
        </div>
        <p className="text-sm text-muted-foreground">
          A PyTorch research prototype (trained on synthetic conversations) served from <code className={code}>ra-cmf/</code> with
          <code className={`${code} mx-1`}>npm run ra-cmf</code> and reached at <code className={code}>RA_CMF_INFERENCE_URL</code>. Run it from a call&apos;s
          Research model tab; its scores are kept separate from the LeadFlow AI readiness. See the Research page and
          <code className={`${code} ml-1`}>docs/RA-CMF-INTEGRATION.md</code>.
        </p>
      </Card>

      <Card className="gap-4 px-5 py-5">
        <h2 className="text-base font-semibold">Telephony</h2>
        <p className="text-sm text-muted-foreground">
          LeadFlow does not place or record calls. Calls are logged manually and recordings are uploaded. Each call has reserved
          <code className={`${code} mx-1`}>telephonyProvider</code>/<code className={`${code} mx-1`}>externalCallId</code> fields for a future integration.
        </p>
        <dl className="divide-y">
          <Row label="Max recording size">{status.limits.maxRecordingMb} MB</Row>
          <Row label="Max import file size">{status.limits.maxImportMb} MB</Row>
        </dl>
      </Card>
    </div>
  );
}
