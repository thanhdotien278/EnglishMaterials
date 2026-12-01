import { Skeleton } from '@/components/ui/skeleton';

/**
 * Route-level skeleton loader for /my-results/[submissionId] (UX-DR9).
 */
export default function StudentResultDetailLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="result-detail-loading"
      className="space-y-6"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-9 w-36 rounded-lg" />
      </div>

      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
            <Skeleton className="h-8 w-80 max-w-full" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <Skeleton className="h-20 w-36 rounded-2xl" />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <Skeleton className="h-6 w-64" />
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="space-y-2.5 rounded-xl border border-border bg-background/60 p-4"
          >
            <div className="flex justify-between">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </section>
    </div>
  );
}
