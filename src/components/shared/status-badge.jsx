import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ANALYSIS_STATUSES,
  CALL_OUTCOMES,
  EXPERIMENT_STATUSES,
  LEAD_STATUSES,
  PRIORITIES,
  READINESS,
  TRANSCRIPT_STATUSES,
  labelOf,
} from "@/constants";

/** Soft badge styles: light tint, darker text and a thin ring of the same hue. */
export const BADGE_TONES = {
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  gray: "bg-gray-50 text-gray-600 ring-gray-400/25",
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  teal: "bg-teal-50 text-teal-700 ring-teal-600/20",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/25",
  green: "bg-green-50 text-green-700 ring-green-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  dashed: "bg-gray-50 text-gray-600 ring-0 border border-dashed border-gray-400",
};

/** Generic pill badge. Status is always shown as text, never by colour alone. */
export function Badge({ tone = "slate", spinner = false, icon: Icon, className, children, title }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        BADGE_TONES[tone] ?? BADGE_TONES.slate,
        className
      )}
    >
      {spinner && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
      {Icon && !spinner && <Icon className="size-3" aria-hidden="true" />}
      <span className="truncate">{children}</span>
    </span>
  );
}

function EnumBadge({ map, value, className, fallback = "—" }) {
  if (!value) return <span className="text-muted-foreground">{fallback}</span>;
  const meta = map[value];
  return (
    <Badge tone={meta?.tone ?? "slate"} spinner={meta?.spinner} className={className}>
      {labelOf(map, value)}
    </Badge>
  );
}

export const LeadStatusBadge = ({ status, className }) => (
  <EnumBadge map={LEAD_STATUSES} value={status} className={className} />
);
export const ReadinessBadge = ({ readiness, className, fallback = "Not assessed" }) => (
  <EnumBadge map={READINESS} value={readiness} className={className} fallback={fallback} />
);
export const AnalysisStatusBadge = ({ status, className }) => (
  <EnumBadge map={ANALYSIS_STATUSES} value={status} className={className} />
);
export const TranscriptStatusBadge = ({ status, className }) => (
  <EnumBadge map={TRANSCRIPT_STATUSES} value={status} className={className} />
);
export const OutcomeBadge = ({ outcome, className }) => (
  <EnumBadge map={CALL_OUTCOMES} value={outcome} className={className} />
);
export const PriorityBadge = ({ priority, className }) => (
  <EnumBadge map={PRIORITIES} value={priority} className={className} />
);
export const ExperimentStatusBadge = ({ status, className }) => (
  <EnumBadge map={EXPERIMENT_STATUSES} value={status} className={className} />
);
