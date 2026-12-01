import { Skeleton } from '@/components/ui/skeleton';

/**
 * Route-level skeleton loader for /teacher/classes (UX-DR9).
 */
export default function TeacherClassesLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="teacher-classes-loading"
      className="space-y-6"
    >
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-14 w-24 rounded-xl" />
            <Skeleton className="h-14 w-24 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-lg" />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:flex-row md:items-center">
        <Skeleton className="h-10 flex-1 rounded-lg" />
        <Skeleton className="h-10 w-44 rounded-lg" />
        <Skeleton className="h-10 w-40 rounded-lg" />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-6 w-52" />
                <Skeleton className="h-3.5 w-44" />
              </div>
              <Skeleton className="h-12 w-24 rounded-lg" />
            </div>
            <Skeleton className="h-16 w-full rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-36" />
              <div className="flex gap-2">
                <Skeleton className="h-7 w-28 rounded-full" />
                <Skeleton className="h-7 w-28 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
