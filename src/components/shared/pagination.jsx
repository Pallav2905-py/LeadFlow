"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/shared/filter-select";
import { useUrlParams } from "@/hooks/use-url-params";
import { PAGE_SIZE_OPTIONS } from "@/constants";
import { formatNumber } from "@/lib/format";

/** "Showing 1–20 of 134" + page size + previous/next, driven by URL params. */
export function Pagination({ page, pageSize, total, pageCount, showPageSize = true }) {
  const { setParams, isPending } = useUrlParams();
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3 text-[13px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <p className="tabular-nums" aria-live="polite">
        Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </p>
      <div className="flex items-center gap-2">
        {showPageSize && (
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline">Rows per page</span>
            <FilterSelect
              label="Rows per page"
              includeAll={false}
              value={String(pageSize)}
              options={PAGE_SIZE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
              onChange={(v) => setParams({ pageSize: v })}
              className="min-w-[72px]"
            />
          </div>
        )}
        <span className="px-1 tabular-nums">
          Page {page} of {pageCount}
        </span>
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Previous page"
          disabled={page <= 1 || isPending}
          onClick={() => setParams({ page: page - 1 }, { resetPage: false })}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Next page"
          disabled={page >= pageCount || isPending}
          onClick={() => setParams({ page: page + 1 }, { resetPage: false })}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
