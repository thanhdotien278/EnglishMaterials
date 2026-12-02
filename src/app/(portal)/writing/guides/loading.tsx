import { Skeleton } from '@/components/ui/skeleton';

export default function WritingGuidesLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="rounded-2xl border border-border bg-surface p-6">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="mt-3 h-8 w-80" />
        <Skeleton className="mt-2 h-4 w-full max-w-2xl" />
      </div>

      <div className="rounded-xl border border-border bg-surface p-5">
        <Skeleton className="h-10 w-full" />
        <div className="mt-3 flex gap-2">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-surface p-5 space-y-3"
          >
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
