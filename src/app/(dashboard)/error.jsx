"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

/** Friendly error state for every dashboard page, with a retry button. */
export default function DashboardError({ error, reset }) {
  const dbHint = /prisma|database|mongo|connect/i.test(error?.message ?? "");
  return (
    <Card>
      <EmptyState
        icon={AlertTriangle}
        tint="amber"
        title="Something went wrong"
        description={
          dbHint
            ? "LeadFlow could not reach the database. Check MONGODB_URI in .env and that your IP is on the Atlas network access list."
            : "This page could not be loaded. Please try again."
        }
      >
        <Button onClick={() => reset()}>
          <RotateCcw /> Try again
        </Button>
      </EmptyState>
      {error?.digest && <p className="pb-4 text-center text-xs text-muted-foreground">Reference: {error.digest}</p>}
    </Card>
  );
}
