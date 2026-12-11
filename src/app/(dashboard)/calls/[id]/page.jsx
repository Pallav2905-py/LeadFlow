import CallNotFound from "./not-found";
import { CallHeader } from "@/components/calls/call-header";
import { CallDetailTabs } from "@/components/calls/call-detail-tabs";
import { requirePageUser } from "@/lib/session";
import { isAdmin, isObjectId } from "@/lib/permissions";
import { AppError } from "@/lib/errors";
import { getCall } from "@/services/call.service";
import { hashTranscript, listCallAnalyses } from "@/services/ai-analysis.service";
import { getAiStatus } from "@/services/ai-status.service";
import { listCallPredictions } from "@/services/ra-cmf.service";

export async function generateMetadata() {
  return { title: "Call" };
}

export default async function CallDetailPage({ params }) {
  const user = await requirePageUser();
  const { id } = await params;
  // Rendered directly rather than throwing notFound: throwing inside the streamed
  // loading boundary can leave the response hanging under `next dev` (Next.js 16).
  if (!isObjectId(id)) return <CallNotFound />;

  let call;
  try {
    call = await getCall(user, id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return <CallNotFound />;
    throw error;
  }
  const [analyses, predictions] = await Promise.all([listCallAnalyses(user, id), listCallPredictions(user, id)]);
  const status = getAiStatus();
  const canManage = isAdmin(user) || call.createdById === user.id;

  return (
    <div className="space-y-6">
      <CallHeader call={call} canDelete={canManage} />
      <CallDetailTabs
        call={call}
        analyses={analyses}
        canManageRecording={canManage}
        ai={{ aiConfigured: status.ai.configured, stt: status.stt }}
        currentTranscriptHash={call.transcript?.text ? hashTranscript(call.transcript.text) : null}
        maxRecordingMb={status.limits.maxRecordingMb}
        raCmf={{ configured: status.raCmf.configured, predictions }}
      />
    </div>
  );
}
