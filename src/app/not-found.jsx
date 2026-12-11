import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { EmptyState } from "@/components/shared/empty-state";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 px-6">
      <Logo />
      <div className="w-full max-w-md rounded-xl border bg-card shadow-card">
        <EmptyState icon={Compass} tint="slate" title="Page not found" description="The page you are looking for does not exist or has moved.">
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </EmptyState>
      </div>
    </div>
  );
}
