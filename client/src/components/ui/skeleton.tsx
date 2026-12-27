import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('ledger-skeleton rounded bg-line/60', className)} aria-hidden />;
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line" aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-8 w-8 rounded-md" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-2.5 w-28" />
            <Skeleton className="h-2 w-40" />
          </div>
          <Skeleton className="hidden h-2.5 w-24 sm:block" />
          <Skeleton className="hidden h-2.5 w-16 md:block" />
          <Skeleton className="h-5 w-16 rounded" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      ))}
    </div>
  );
}
