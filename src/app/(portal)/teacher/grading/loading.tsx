import { Skeleton } from '@/components/ui/skeleton';

/**
 * Route-level skeleton loader for /teacher/grading (UX-DR9).
 */
export default function TeacherGradingLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="teacher-grading-loading"
      className="space-y-6"
    >
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Skeleton className="h-9 w-48 rounded-lg" />
            <Skeleton className="h-9 w-36 rounded-lg" />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-20 rounded-xl" />
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs">
        <Skeleton className="h-6 w-44" />
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs">
        <Skeleton className="h-6 w-48" />
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </section>
    </div>
  );
}
