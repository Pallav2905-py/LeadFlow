"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleDashed, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";

/** "Model not connected" / "Connected (version x)" – checked live against RA_CMF_INFERENCE_URL. */
export function IntegrationStatus({ initial }) {
  const [status, setStatus] = useState(initial);
  const [checking, setChecking] = useState(false);

  async function check() {
    setChecking(true);
    try {
      const data = await apiFetch("/api/research/status");
      setStatus(data.status);
    } catch {
      setStatus((s) => ({ ...s, connected: false, error: "Status check failed." }));
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (!initial.configured) return;
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, [initial.configured]);

  const icon = status.connected ? (
    <CheckCircle2 className="size-5 text-green-600" />
  ) : status.configured ? (
    <XCircle className="size-5 text-red-600" />
  ) : (
    <CircleDashed className="size-5 text-slate-400" />
  );

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-white p-5">
      <div className="flex items-start gap-3">
        {icon}
        <div className="space-y-1">
          <p className="font-semibold">
            {status.connected ? `Connected (version ${status.modelVersion ?? "unknown"})` : "Model not connected"}
          </p>
          <p className="text-sm text-muted-foreground">
            {status.connected
              ? "The RA-CMF inference service is reachable. Open a call and use its Research model tab to run it. Predictions are stored as LeadScore records with source RA_CMF, shown beside – never mixed with – LeadFlow AI results."
              : status.configured
                ? `RA_CMF_INFERENCE_URL is set, but the service is not reachable${status.error ? `: ${status.error}` : "."} Start it with npm run ra-cmf.`
                : "RA_CMF_INFERENCE_URL is not set. Start the service with npm run ra-cmf and set RA_CMF_INFERENCE_URL=http://127.0.0.1:8000 in .env. Until then, readiness comes only from the LeadFlow AI (LLM) heuristic."}
          </p>
        </div>
      </div>
      {status.configured && (
        <Button variant="secondary" size="sm" onClick={check} disabled={checking}>
          {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Check again
        </Button>
      )}
    </div>
  );
}
