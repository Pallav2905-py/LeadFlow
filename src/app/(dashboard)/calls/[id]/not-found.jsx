import Link from "next/link";
import { PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default function CallNotFound() {
  return (
    <Card>
      <EmptyState icon={PhoneOff} tint="slate" title="Call not found" description="This call does not exist, was deleted, or belongs to a lead assigned to another rep.">
        <Button asChild>
          <Link href="/calls">Back to calls</Link>
        </Button>
      </EmptyState>
    </Card>
  );
}
