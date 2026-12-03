import { Skeleton } from '@/components/ui/skeleton';

/**
 * Route-level skeleton loader for /writing/guides/[slug] (UX-DR9).
 */
export default function WritingGuideDetailLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="writing-guide-detail-loading"
      className="space-y-6"
    >
      {/* Guide Header */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-4 w-40" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-2.5">
            <Skeleton className="h-8 w-80 max-w-full" />
            <Skeleton className="h-4 w-64 max-w-full" />
            <Skeleton className="h-4 w-[32rem] max-w-full" />
          </div>
          <Skeleton className="h-9 w-44 shrink-0 rounded-lg" />
        </div>
      </section>

      {/* Main Split Reader: TOC + Step Content */}
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="lg:self-start">
          <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-xs">
            <Skeleton className="h-4 w-32" />
            <div className="space-y-2 border-t border-border pt-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-8 w-full rounded-lg" />
              ))}
            </div>
          </div>
        </aside>

        <div className="space-y-6">
          {Array.from({ length: 2 }).map((_, index) => (
            <section
              key={index}
              className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="space-y-2 border-b border-border pb-4">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-6 w-72 max-w-full" />
                <Skeleton className="h-4 w-full max-w-2xl" />
              </div>

              <div className="space-y-2.5 rounded-xl border border-border bg-surface-subtle/50 p-4">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <Skeleton className="h-28 w-full rounded-xl" />
                <Skeleton className="h-28 w-full rounded-xl" />
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
