"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useUrlParams } from "@/hooks/use-url-params";
import { cn } from "@/lib/utils";

/** Table header button that toggles ?sort=&dir= in the URL. */
export function SortHeader({ field, label, currentSort, currentDir, className }) {
  const { setParams } = useUrlParams();
  const active = currentSort === field;
  const Icon = !active ? ArrowUpDown : currentDir === "asc" ? ArrowUp : ArrowDown;
  const nextDir = active && currentDir === "desc" ? "asc" : "desc";

  return (
    <button
      type="button"
      onClick={() => setParams({ sort: field, dir: nextDir })}
      className={cn(
        "-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
        active && "text-foreground",
        className
      )}
      aria-label={`Sort by ${label}${active ? (currentDir === "asc" ? ", currently ascending" : ", currently descending") : ""}`}
    >
      {label}
      <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden="true" />
    </button>
  );
}
