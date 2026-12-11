"use client";

import Link from "next/link";
import { FileSpreadsheet, PhoneCall, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuickActions } from "@/components/layout/quick-actions";

/** Dashboard header quick actions – each opens the real dialog or page. */
export function QuickActionButtons() {
  const { openAddLead, openLogCall } = useQuickActions();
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
      <Button variant="secondary" onClick={() => openLogCall()}>
        <PhoneCall /> Upload call
      </Button>
      <Button variant="secondary" asChild>
        <Link href="/ai-insights">
          <Sparkles className="text-ai" /> View AI insights
        </Link>
      </Button>
    </>
  );
}

/** Action button for one step of the "Get started" checklist. */
export function ChecklistAction({ step }) {
  const { openAddLead, openLogCall, openFollowUp } = useQuickActions();
  const props = { size: "sm", variant: "secondary" };
  switch (step) {
    case "lead":
      return <Button {...props} onClick={openAddLead}>Add lead</Button>;
    case "call":
      return <Button {...props} onClick={() => openLogCall()}>Log call</Button>;
    case "transcript":
      return (
        <Button {...props} asChild>
          <Link href="/calls">Open calls</Link>
        </Button>
      );
    case "analysis":
      return (
        <Button {...props} asChild>
          <Link href="/calls?analysis=NOT_ANALYZED">Analyze a call</Link>
        </Button>
      );
    case "followUp":
      return <Button {...props} onClick={() => openFollowUp()}>Schedule</Button>;
    default:
      return null;
  }
}
