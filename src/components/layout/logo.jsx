import { Waves } from "lucide-react";
import { cn } from "@/lib/utils";

/** LeadFlow mark: a Lucide icon in a blue rounded square, plus the wordmark. */
export function Logo({ collapsed = false, className }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
        <Waves className="size-[18px]" strokeWidth={2.25} aria-hidden="true" />
      </span>
      {!collapsed && <span className="text-[17px] font-semibold tracking-tight text-foreground">LeadFlow</span>}
      {collapsed && <span className="sr-only">LeadFlow</span>}
    </span>
  );
}
