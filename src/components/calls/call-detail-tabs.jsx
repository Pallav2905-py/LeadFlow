"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FileText, FlaskConical, Info, Loader2, Sparkles } from "lucide-react";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UrlTabs } from "@/components/shared/url-tabs";
import { CallOverview } from "@/components/calls/call-overview";
import { TranscriptPanel } from "@/components/calls/transcript-panel";
import { AnalysisPanel } from "@/components/ai/analysis-panel";
import { RaCmfPanel } from "@/components/research/ra-cmf-panel";

/** Overview / Transcript / AI analysis / Research model tabs of the call page. */
export function CallDetailTabs({ call, analyses, canManageRecording, ai, maxRecordingMb, currentTranscriptHash, raCmf }) {
  const router = useRouter();
  const transcribing = call.transcriptStatus === "PROCESSING";

  // Transcription runs on the server after upload: refresh until it finishes.
  useEffect(() => {
    if (!transcribing) return undefined;
    const timer = setInterval(() => router.refresh(), 1500);
    return () => clearInterval(timer);
  }, [transcribing, router]);

  return (
    <UrlTabs defaultValue="overview" values={["overview", "transcript", "analysis", "research"]}>
      <TabsList>
        <TabsTrigger value="overview">
          <Info /> Overview
        </TabsTrigger>
        <TabsTrigger value="transcript">
          {transcribing ? <Loader2 className="animate-spin" aria-label="Transcribing" /> : <FileText />} Transcript
        </TabsTrigger>
        <TabsTrigger value="analysis">
          <Sparkles /> AI analysis
        </TabsTrigger>
        <TabsTrigger value="research">
          <FlaskConical /> Research model
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview">
        <CallOverview call={call} canManageRecording={canManageRecording} maxRecordingMb={maxRecordingMb} stt={ai.stt} />
      </TabsContent>
      <TabsContent value="transcript">
        <TranscriptPanel call={call} stt={ai.stt} aiConfigured={ai.aiConfigured} hasAnalysis={analyses.some((a) => a.status === "COMPLETED")} />
      </TabsContent>
      <TabsContent value="analysis">
        <AnalysisPanel call={call} analyses={analyses} aiConfigured={ai.aiConfigured} currentTranscriptHash={currentTranscriptHash} />
      </TabsContent>
      <TabsContent value="research">
        <RaCmfPanel call={call} predictions={raCmf.predictions} configured={raCmf.configured} />
      </TabsContent>
    </UrlTabs>
  );
}
