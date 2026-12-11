"use client";

import Link from "next/link";
import { Download, FileSpreadsheet, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useQuickActions } from "@/components/layout/quick-actions";

/** Header actions on /leads: export (current filters), import, add. */
export function LeadsPageActions({ canExport }) {
  const { openAddLead } = useQuickActions();
  const searchParams = useSearchParams();
  const exportHref = `/api/leads/export${searchParams.toString() ? `?${searchParams}` : ""}`;
  return (
    <>
      {canExport && (
        <Button variant="secondary" asChild>
          <a href={exportHref} download>
            <Download /> Export CSV
          </a>
        </Button>
      )}
      <Button variant="secondary" asChild>
        <Link href="/leads/import">
          <FileSpreadsheet /> Import leads
        </Link>
      </Button>
      <Button onClick={openAddLead}>
        <Plus /> Add lead
      </Button>
    </>
  );
}

/** Buttons used inside the "no leads yet" empty state. */
export function LeadsEmptyActions() {
  const { openAddLead } = useQuickActions();
  return (
    <>
      <Button onClick={openAddLead}>
        <Plus /> Add lead
      </Button>
      <Button variant="secondary" asChild>
        <Link href="/leads/import">
          <FileSpreadsheet /> Import leads
        </Link>
      </Button>
    </>
  );
}
