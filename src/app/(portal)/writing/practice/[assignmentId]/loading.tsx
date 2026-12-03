import { Skeleton } from '@/components/ui/skeleton';

export default function WritingPracticeWorkspaceLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="writing-practice-workspace-loading"
      className="space-y-5"
    >
      <span className="sr-only">Đang tải dữ liệu... / Loading...</span>
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-7 w-72 max-w-full" />
          </div>
          <div className="flex gap-3">
            <Skeleton className="h-16 w-28 rounded-xl" />
            <Skeleton className="h-16 w-28 rounded-xl" />
            <Skeleton className="h-16 w-28 rounded-xl" />
          </div>
        </div>
      </section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Skeleton className="h-96 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    </div>
  );
}
