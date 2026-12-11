import { cn } from "@/lib/utils";

const TINTS = {
  blue: "bg-primary-soft text-primary",
  indigo: "bg-ai-soft text-ai",
  teal: "bg-teal-soft text-teal",
  amber: "bg-amber-50 text-amber-600",
  slate: "bg-slate-100 text-slate-500",
  green: "bg-green-50 text-green-600",
};

/**
 * Empty state: tinted icon circle, short title, one helpful sentence, actions.
 * `compact` is used inside cards and charts.
 */
export function EmptyState({ icon: Icon, title, description, children, tint = "blue", compact = false, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className
      )}
    >
      {Icon && (
        <div className={cn("flex items-center justify-center rounded-full", compact ? "size-10" : "size-12", TINTS[tint])}>
          <Icon className={compact ? "size-5" : "size-6"} aria-hidden="true" />
        </div>
      )}
      <div className="space-y-1">
        <p className={cn("font-semibold text-foreground", compact ? "text-sm" : "text-base")}>{title}</p>
        {description && <p className="mx-auto max-w-sm text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}
