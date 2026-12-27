import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-16 text-center', className)}>
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface/80 text-muted shadow-[var(--shadow-card)]">
        {icon}
      </div>
      <h3 className="mt-3.5 text-sm font-semibold tracking-[-0.01em] text-ink">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
