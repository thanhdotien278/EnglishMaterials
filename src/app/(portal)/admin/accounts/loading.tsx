import { Skeleton } from '@/components/ui/skeleton';

export default function AdminAccountsLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="admin-accounts-loading"
      className="space-y-6"
    >
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2.5">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <Skeleton className="h-10 w-36 rounded-lg" />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-20 rounded-xl" />
          ))}
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-surface p-4">
        <Skeleton className="h-10 w-full rounded-lg" />
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-14 w-full rounded-xl" />
        ))}
      </section>
    </div>
  );
}
