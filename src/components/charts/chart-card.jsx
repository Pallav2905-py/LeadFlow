import { BarChart3 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";

/**
 * Shared wrapper for every chart: title, short description, optional filter
 * slot and an empty state that replaces the chart when there is not enough data.
 */
export function ChartCard({
  title,
  description,
  action,
  isEmpty = false,
  emptyTitle = "Not enough data yet",
  emptyDescription,
  emptyIcon = BarChart3,
  className,
  bodyClassName,
  children,
}) {
  return (
    <Card className={cn("gap-4 py-5", className)}>
      <div className="flex items-start justify-between gap-3 px-5">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className={cn("px-5", bodyClassName)}>
        {isEmpty ? (
          <EmptyState compact icon={emptyIcon} tint="slate" title={emptyTitle} description={emptyDescription} />
        ) : (
          children
        )}
      </div>
    </Card>
  );
}
