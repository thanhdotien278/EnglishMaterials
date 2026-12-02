import { Skeleton } from '@/components/ui/skeleton';

export default function TeacherGradingWorkspaceLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6" aria-busy="true">
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-7 w-80" />
        <Skeleton className="h-4 w-64" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-[460px] w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
