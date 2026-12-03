import { Skeleton } from '@/components/ui/skeleton';

export default function WritingPracticeHubLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="writing-practice-hub-loading"
      className="space-y-6"
    >
      <span className="sr-only">Đang tải dữ liệu... / Loading...</span>
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <Skeleton className="h-5 w-44 rounded-full" />
        <Skeleton className="mt-3 h-8 w-80 max-w-full" />
        <Skeleton className="mt-2 h-4 w-96 max-w-full" />
      </section>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs"
          >
            <Skeleton className="h-5 w-28 rounded-full" />
            <Skeleton className="h-6 w-56 max-w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-9 w-32 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
