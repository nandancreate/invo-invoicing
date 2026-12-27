import type { DisplayStatus, Invoice } from '@/types';

export const STATUS_META: Record<
  DisplayStatus,
  { label: string; className: string; dot: string; description: string }
> = {
  draft: {
    label: 'Draft',
    className: 'border-draft-border bg-draft-soft text-draft',
    dot: 'bg-draft',
    description: 'Not finalised',
  },
  open: {
    label: 'Open',
    className: 'border-open-border bg-open-soft text-open',
    dot: 'bg-open',
    description: 'Awaiting payment',
  },
  paid: {
    label: 'Paid',
    className: 'border-paid-border bg-paid-soft text-paid',
    dot: 'bg-paid',
    description: 'Payment received',
  },
  past_due: {
    label: 'Past Due',
    className: 'border-overdue-border bg-overdue-soft text-overdue',
    dot: 'bg-overdue',
    description: 'Payment overdue',
  },
};

export function displayStatus(invoice: Pick<Invoice, 'status' | 'pastDue'>): DisplayStatus {
  return invoice.pastDue ? 'past_due' : invoice.status;
}
