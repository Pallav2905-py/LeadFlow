"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Compact select used in filter toolbars. The "all" option clears the filter.
 * @param {{ label: string, value?: string, options: {value: string, label: string}[], onChange: (v: string) => void, allLabel?: string }} props
 */
export function FilterSelect({ label, value, options, onChange, allLabel, className, includeAll = true }) {
  return (
    <Select value={value || "all"} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label} className={cn("h-8 min-w-[140px] text-[13px]", className)}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {includeAll && <SelectItem value="all">{allLabel ?? `All ${label.toLowerCase()}`}</SelectItem>}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
