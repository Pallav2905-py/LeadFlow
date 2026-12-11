import Link from "next/link";
import { UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default function LeadNotFound() {
  return (
    <Card>
      <EmptyState icon={UserX} tint="slate" title="Lead not found" description="This lead does not exist, was deleted, or is assigned to another rep.">
        <Button asChild>
          <Link href="/leads">Back to leads</Link>
        </Button>
      </EmptyState>
    </Card>
  );
}
