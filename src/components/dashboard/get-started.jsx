import { CheckCircle2, Circle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ChecklistAction } from "@/components/dashboard/quick-action-buttons";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "lead", flag: "hasLead", title: "Add a lead", text: "Add one by hand or import a CSV / Excel file." },
  { key: "call", flag: "hasCall", title: "Log a call", text: "Record a call with that lead, with an optional recording." },
  { key: "transcript", flag: "hasTranscript", title: "Upload a call recording", text: "Recordings are transcribed automatically." },
  { key: "analysis", flag: "hasAnalysis", title: "Analyze the conversation", text: "Get intent, objections and readiness from LeadFlow AI." },
  { key: "followUp", flag: "hasFollowUp", title: "Schedule a follow-up", text: "Plan the next touchpoint so nothing slips." },
];

/** Checklist shown to new organizations instead of empty charts. */
export function GetStarted({ checklist }) {
  const done = STEPS.filter((s) => checklist[s.flag]).length;
  return (
    <Card className="gap-4 px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Get started with LeadFlow</h2>
          <p className="text-[13px] text-muted-foreground">Five steps to see the full workflow with your own data.</p>
        </div>
        <span className="text-sm text-muted-foreground tabular-nums">
          {done} of {STEPS.length} done
        </span>
      </div>
      <ol className="divide-y rounded-lg border">
        {STEPS.map((step, index) => {
          const complete = checklist[step.flag];
          return (
            <li key={step.key} className="flex items-center gap-3 px-4 py-3">
              {complete ? (
                <CheckCircle2 className="size-5 shrink-0 text-green-600" aria-label="Done" />
              ) : (
                <Circle className="size-5 shrink-0 text-slate-300" aria-label="Not done" />
              )}
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-medium", complete && "text-muted-foreground line-through")}>
                  {index + 1}. {step.title}
                </p>
                <p className="text-xs text-muted-foreground">{step.text}</p>
              </div>
              {!complete && <ChecklistAction step={step.key} />}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
