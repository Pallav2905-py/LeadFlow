import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default function DashboardNotFound() {
  return (
    <Card>
      <EmptyState icon={Compass} tint="slate" title="Not found" description="This record does not exist, was deleted, or you do not have access to it.">
        <Button asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </EmptyState>
    </Card>
  );
}
