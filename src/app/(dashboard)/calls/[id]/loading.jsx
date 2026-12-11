import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function CallLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading call">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-9 w-80" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 px-5 py-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </Card>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}
