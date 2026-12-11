"use client";

import { PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuickActions } from "@/components/layout/quick-actions";

export function LogCallButton({ variant = "default", label = "Log call" }) {
  const { openLogCall } = useQuickActions();
  return (
    <Button variant={variant} onClick={() => openLogCall()}>
      <PhoneCall /> {label}
    </Button>
  );
}
