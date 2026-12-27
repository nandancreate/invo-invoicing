import { cn } from '@/lib/cn';
import { STATUS_META, displayStatus } from '@/lib/status';
import type { DisplayStatus, Invoice } from '@/types';

const STATUS_STYLE: Record<
  DisplayStatus,
  { label: string; text: string; glyph: string }
> = {
  paid: {
    label: 'Paid',
    text: 'text-paid',
    glyph: 'bg-paid',
  },
  open: {
    label: 'Open',
    text: 'text-ink',
    glyph: 'bg-ink',
  },
  past_due: {
    label: 'Past due',
    text: 'text-overdue',
    glyph: 'bg-overdue',
  },
  draft: {
    label: 'Draft',
    text: 'text-muted',
    glyph: 'border border-faint bg-transparent',
  },
};

export function StatusBadge({
  invoice,
  className,
}: {
  invoice: Pick<Invoice, 'status' | 'pastDue'>;
  className?: string;
}) {
  const status = displayStatus(invoice);
  const meta = STATUS_META[status];
  const style = STATUS_STYLE[status];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium tracking-[-0.005em]',
        style.text,
        className,
      )}
      title={meta.description}
    >
      <span className={cn('h-[5px] w-[5px] shrink-0 rounded-[1px]', style.glyph)} aria-hidden />
      {style.label}
    </span>
  );
}

export function Badge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center rounded-md border border-line bg-surface px-2 text-xs font-medium tracking-[-0.005em] text-muted',
        className,
      )}
    >
      {children}
    </span>
  );
}
