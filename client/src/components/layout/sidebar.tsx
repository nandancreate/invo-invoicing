'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Check, FileText, LayoutGrid, Settings2, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { BrandMark } from '@/components/brand-mark';
import { detectStateFromGstin } from '@/components/clients/client-form-modal';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMoneyCompact } from '@/lib/format';
import type { InvoiceListResponse } from '@/types';

export const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutGrid, shortcut: 'G O' },
  { href: '/invoices', label: 'Invoices', icon: FileText, shortcut: 'G I' },
  { href: '/clients', label: 'Clients', icon: Users, shortcut: 'G C' },
  { href: '/settings', label: 'Settings', icon: Settings2, shortcut: 'G S' },
] as const;

export function Sidebar({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { toast } = useToast();
  const [copiedGstin, setCopiedGstin] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const { data } = useQuery({
    queryKey: ['invoices-rail'],
    queryFn: () => apiFetch<InvoiceListResponse>('/api/invoices?limit=100'),
    staleTime: 30_000,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== undefined) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const studioName = user?.business.name || 'Workspace';
  const studioGstin = (user?.business.gstin ?? '').trim().toUpperCase();
  const studioState = detectStateFromGstin(studioGstin);

  const handleCopyGstin = async () => {
    if (!studioGstin) return;
    try {
      await navigator.clipboard.writeText(studioGstin);
      setCopiedGstin(true);
      toast({ title: 'Copied GSTIN', description: studioGstin });
      if (copyTimerRef.current !== undefined) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedGstin(false), 1200);
    } catch {
      toast({ title: 'Copy failed', description: studioGstin, variant: 'error' });
    }
  };

  const invoices = data?.invoices ?? [];
  let collected = 0;
  let open = 0;
  let pastDue = 0;
  for (const inv of invoices) {
    if (inv.status === 'paid') collected += inv.totalPaise;
    else if (inv.status === 'open' && inv.pastDue) pastDue += inv.totalPaise;
    else if (inv.status === 'open') open += inv.totalPaise;
  }
  const settledDenominator = collected + open + pastDue;
  const settlementPct =
    settledDenominator > 0 ? Math.round((collected / settledDenominator) * 100) : 0;

  return (
    <div
      className="flex h-full flex-col border-r border-line bg-sidebar"
      style={{ '--ease-out': 'cubic-bezier(0.23, 1, 0.32, 1)' } as React.CSSProperties}
    >
      <div className="flex h-16 shrink-0 items-center gap-2 border-b border-line px-4">
        <Link
          href="/invoices"
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md transition-opacity duration-150 hover:opacity-90"
          aria-label="Invo — invoices"
        >
          <BrandMark className="h-7 w-7" />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold leading-tight tracking-[-0.02em] text-ink">
              Invo
            </span>
            <span className="block truncate font-mono text-[9.5px] font-medium uppercase tracking-[0.09em] text-subtle">
              GST Ledger
            </span>
          </span>
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.95]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        <p className="micro-label px-2.5 pb-1.5">Workspace</p>
        <div className="grid gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-2.5 rounded-r-md border-l-2 pr-2.5 pl-2 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.985]',
                  active
                    ? 'border-ink bg-surface/80 text-ink'
                    : 'border-transparent text-muted hover:bg-surface/60 hover:text-ink',
                )}
              >
                <Icon
                  className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-ink' : 'text-subtle')}
                  strokeWidth={active ? 2 : 1.8}
                />
                <span className="flex-1 truncate">{item.label}</span>
                <span className="mono-num text-[10px] text-subtle">{item.shortcut}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="shrink-0 space-y-3 border-t border-line p-3">
        <div className="rounded-md border border-line bg-paper px-2.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="micro-label text-ink">FY 26–27 ledger</span>
            <span className="mono-num text-[10px] text-paid">{settlementPct}%</span>
          </div>
          <div className="mt-2 h-[2px] w-full overflow-hidden bg-line">
            <div
              className="h-full bg-paid transition-[width] duration-300 ease-[var(--ease-out)]"
              style={{ width: `${settlementPct}%` }}
            />
          </div>
          <div className="mt-2.5 space-y-1 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-muted">Collected</span>
              <span className="mono-num font-medium text-paid">
                {formatMoneyCompact(collected)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Open</span>
              <span className="mono-num font-medium text-ink">{formatMoneyCompact(open)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Past due</span>
              <span className="mono-num font-medium text-overdue">
                {formatMoneyCompact(pastDue)}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-line pt-3">
          <div className="truncate text-[12px] font-medium text-ink">{studioName}</div>
          {studioGstin ? (
            <button
              type="button"
              onClick={handleCopyGstin}
              data-cursor="Copy"
              className="mono-num mt-0.5 inline-flex max-w-full items-center gap-1.5 text-left text-[10.5px] text-subtle transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
            >
              <span className="truncate">
                {studioGstin}
                {studioState ? ` · ${studioState.abbr}` : ''}
              </span>
              {copiedGstin && <Check className="h-3 w-3 shrink-0 text-paid" />}
            </button>
          ) : (
            <p className="mono-num mt-0.5 text-[10.5px] text-subtle">No origin GSTIN</p>
          )}
        </div>
      </div>
    </div>
  );
}
