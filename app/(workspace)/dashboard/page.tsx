import { Suspense } from "react";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { loadCurriculum } from "@/lib/curriculum";

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-content space-y-6 px-4 py-8 sm:px-6" aria-busy="true">
      <div className="h-32 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
        <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
        <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
        <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
      </div>
      <div className="h-44 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
    </div>
  );
}

export default function DashboardPage() {
  const curriculum = loadCurriculum();

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardClient initialCurriculum={curriculum} />
    </Suspense>
  );
}
