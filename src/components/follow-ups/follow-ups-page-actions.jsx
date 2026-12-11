"use client";

import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuickActions } from "@/components/layout/quick-actions";

export function FollowUpsPageActions() {
  const { openFollowUp } = useQuickActions();
  return (
    <Button onClick={() => openFollowUp()}>
      <CalendarPlus /> New follow-up
    </Button>
  );
}
