'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Link2Off,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuth } from '@/components/auth-provider';
import { InvoicePreview } from '@/components/invoices/invoice-preview';
import type { PaperSheet3DProps } from '@/components/three/paper-sheet-3d';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiFetch, downloadInvoicePdf } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  EMPTY_BANK,
  EMPTY_BUSINESS,
  escapeCsvCell,
  formatDateShort,
  formatMoney,
} from '@/lib/format';
import { errorMessage } from '@/lib/forms';
import type {
  Bank,
  Business,
  DisplayStatus,
  Invoice,
  InvoiceCounts,
  InvoiceListResponse,
} from '@/types';

const HeroDraftingPlane = dynamic(
  () => import('@/components/three/hero-drafting-plane').then((m) => m.HeroDraftingPlane),
  { ssr: false },
);
const PaperSheet3D = dynamic(
  () => import('@/components/three/paper-sheet-3d').then((m) => m.PaperSheet3D),
  { ssr: false },
);

type TabKey = 'all' | 'draft' | 'open' | 'paid' | 'past_due';
type SortKey = 'due' | 'amount' | null;
type SortDir = 'asc' | 'desc';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'open', label: 'Open' },
  { key: 'paid', label: 'Paid' },
  { key: 'past_due', label: 'Past Due' },
];

function countFor(tab: TabKey, counts: InvoiceCounts | undefined) {
  if (!counts) return null;
  switch (tab) {
    case 'all':
      return counts.all;
    case 'draft':
      return counts.draft;
    case 'open':
      return counts.open;
    case 'paid':
      return counts.paid;
    case 'past_due':
      return counts.pastDue;
  }
}

function supplyTypeLabel(mode: Invoice['gstMode']): string {
  switch (mode) {
    case 'intra':
      return 'Intra-state';
    case 'inter':
      return 'Inter-state';
    case 'none':
      return 'Exempt';
  }
}

function exportGstr1Csv(invoices: Invoice[]) {
  const headers = [
    'Invoice Number',
    'Date',
    'Client Name',
    'Client GSTIN',
    'Place of Supply',
    'Supply Type',
    'Taxable Value (INR)',
    'CGST (INR)',
    'SGST (INR)',
    'IGST (INR)',
    'Invoice Total (INR)',
    'Status',
  ];
  const rows = invoices.map((inv) => [
    inv.number,
    inv.issueDate,
    inv.client.name,
    inv.client.gstin || '',
    inv.client.state || '',
    supplyTypeLabel(inv.gstMode),
    (inv.subtotalPaise / 100).toFixed(2),
    (inv.cgstPaise / 100).toFixed(2),
    (inv.sgstPaise / 100).toFixed(2),
    (inv.igstPaise / 100).toFixed(2),
    (inv.totalPaise / 100).toFixed(2),
    inv.pastDue ? 'Past due' : inv.status,
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `invo-gstr1-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pageList(current: number, total: number): Array<number | 'gap'> {
  if (total <= 6) return Array.from({ length: total }, (_, index) => index + 1);
  if (current <= 3) return [1, 2, 3, 4, 'gap', total];
  if (current >= total - 2) return [1, 'gap', total - 3, total - 2, total - 1, total];
  return [1, 'gap', current - 1, current, current + 1, 'gap', total];
}

function toPaperSheetProps(
  invoice: Invoice,
  business: Business,
  bank: Bank,
): PaperSheet3DProps {
  const studioGstin = business.gstin || '29AABCU9603R1ZM';
  const clientGstin = invoice.client.gstin || '—';
  const studioStateCode = studioGstin.slice(0, 2) || '29';
  const clientStateCode = clientGstin.length >= 2 && /^\d{2}/.test(clientGstin)
    ? clientGstin.slice(0, 2)
    : invoice.gstMode === 'intra'
      ? studioStateCode
      : '27';

  return {
    invoiceNumber: invoice.number,
    issueDate: invoice.issueDate,
    studioName: business.name || 'Your Studio',
    studioGstin,
    studioCity: business.address.split('\n')[0] || 'Bengaluru',
    studioStateCode,
    clientName: invoice.client.name,
    clientGstin,
    clientCity: invoice.client.state || invoice.client.address.split('\n')[0] || '—',
    clientStateCode,
    clientStateName: invoice.client.state || 'India',
    status: invoice.pastDue ? 'Past due' : invoice.status,
    items: invoice.items.map((item, index) => ({
      id: index + 1,
      desc: item.description || 'Untitled item',
      hsn: item.hsnSac || '998314',
      qty: item.quantity,
      ratePaise: item.ratePaise,
      gstBps: Math.round(item.gstRate * 100),
    })),
    subtotalPaise: invoice.subtotalPaise,
    cgstPaise: invoice.cgstPaise,
    sgstPaise: invoice.sgstPaise,
    igstPaise: invoice.igstPaise,
    totalPaise: invoice.totalPaise,
    isIntra: invoice.gstMode === 'intra',
    bankName: bank.bankName || '—',
    accountNo: bank.accountNumber || '—',
    ifsc: bank.ifsc || '—',
    upiId: bank.upiId || '—',
  };
}

function InvoiceRow({
  invoice,
  selected,
  downloading,
  paying,
  onInspect,
  onMarkPaid,
  onDownload,
}: {
  invoice: Invoice;
  selected: boolean;
  downloading: boolean;
  paying: boolean;
  onInspect: () => void;
  onMarkPaid: () => void;
  onDownload: () => void;
}) {
  const display: DisplayStatus = invoice.pastDue ? 'past_due' : invoice.status;
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const copyNumber = (event: React.MouseEvent) => {
    event.stopPropagation();
    navigator.clipboard?.writeText(invoice.number).catch(() => {});
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div
      role="row"
      tabIndex={0}
      onClick={onInspect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) {
          event.preventDefault();
          onInspect();
        }
      }}
      className={cn(
        'ledger-row ledger-grid group cursor-pointer border-b border-line/80 px-4 py-3 transition-colors duration-150 last:border-0 hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary/40 lg:grid lg:grid-cols-[92px_minmax(0,1.5fr)_minmax(0,1.25fr)_74px_104px_120px] lg:items-center',
        selected && 'bg-surface/80',
      )}
    >
      <div className="flex min-w-0 items-center gap-1 pr-2">
        <span className="mono-num truncate text-xs font-medium text-ink">
          {invoice.number}
        </span>
        <button
          type="button"
          onClick={copyNumber}
          aria-label={copied ? `Copied ${invoice.number}` : `Copy ${invoice.number}`}
          title={copied ? 'Copied' : 'Copy invoice number'}
          className={cn(
            'flex h-5 w-5 shrink-0 items-center justify-center rounded text-subtle transition-[opacity,background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.95] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
            copied ? 'opacity-100 text-paid' : 'opacity-0 group-hover:opacity-100',
          )}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        </button>
      </div>

      <div className="min-w-0 pr-3">
        <p className="truncate text-xs font-medium text-ink">
          {invoice.project || 'Untitled project'}
        </p>
        <div className="mt-0.5 flex items-center gap-2">
          <span className="mono-num truncate text-[11px] text-subtle group-hover:hidden">
            {invoice.items.length} {invoice.items.length === 1 ? 'item' : 'items'}
          </span>
          <div className="mono-num hidden items-center gap-1.5 text-[10px] tracking-[0.04em] text-muted group-hover:flex group-focus-within:flex">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDownload();
              }}
              disabled={downloading}
              className="transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {downloading ? 'PDF…' : 'PDF'}
            </button>
            {invoice.status !== 'paid' && (
              <>
                <span aria-hidden>·</span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMarkPaid();
                  }}
                  disabled={paying}
                  className="text-paid transition-colors duration-150 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {paying ? 'MARKING…' : 'MARK PAID'}
                </button>
              </>
            )}
            <span aria-hidden>·</span>
            <Link
              href={`/invoices/${invoice.id}/edit`}
              onClick={(event) => event.stopPropagation()}
              className="transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
            >
              EDIT
            </Link>
          </div>
        </div>
      </div>

      <div className="min-w-0 pr-3">
        <p className="truncate text-xs font-medium text-ink">{invoice.client.name}</p>
        <p className="mono-num truncate text-[11px] text-muted">
          {invoice.client.gstin || invoice.client.email || '—'}
        </p>
      </div>

      <div>
        <span
          className={cn(
            'mono-num text-[11px]',
            display === 'past_due' ? 'font-medium text-overdue' : 'text-muted',
          )}
        >
          {formatDateShort(invoice.dueDate)}
        </span>
      </div>

      <div>
        <StatusBadge invoice={invoice} />
      </div>

      <div className="text-right">
        <span className="mono-num text-xs font-semibold text-ink">
          {formatMoney(invoice.totalPaise)}
        </span>
      </div>
    </div>
  );
}

function InvoiceCard({
  invoice,
  downloading,
  paying,
  onInspect,
  onMarkPaid,
  onDownload,
}: {
  invoice: Invoice;
  downloading: boolean;
  paying: boolean;
  onInspect: () => void;
  onMarkPaid: () => void;
  onDownload: () => void;
}) {
  const display: DisplayStatus = invoice.pastDue ? 'past_due' : invoice.status;
  return (
    <div
      onClick={onInspect}
      className="cursor-pointer border-b border-line p-4 transition-colors duration-150 last:border-0 hover:bg-surface/60"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="mono-num block truncate text-xs font-semibold text-ink">
            {invoice.number}
          </span>
          <p className="mt-0.5 truncate text-[11px] text-muted">{invoice.client.name}</p>
        </div>
        <StatusBadge invoice={invoice} />
      </div>

      <p className="mt-2 truncate text-[11px] text-muted">
        {invoice.project || 'Untitled project'}
      </p>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] text-subtle">Total</p>
          <p className="mono-num text-sm font-semibold text-ink">
            {formatMoney(invoice.totalPaise)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-subtle">Due</p>
          <p
            className={cn(
              'mono-num text-[11px]',
              display === 'past_due' ? 'font-medium text-overdue' : 'text-muted',
            )}
          >
            {formatDateShort(invoice.dueDate)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
        <Link
          href={`/invoices/${invoice.id}/edit`}
          onClick={(event) => event.stopPropagation()}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-paper px-2.5 text-[11px] font-medium text-ink transition-[background-color,border-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface active:scale-[0.97]"
        >
          <Pencil className="h-3 w-3 text-muted" />
          Edit
        </Link>
        <div className="flex items-center gap-1.5">
          {invoice.status !== 'paid' && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onMarkPaid();
              }}
              disabled={paying}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-paper px-2 text-[11px] font-medium text-paid transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-paid-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Mark paid
            </button>
          )}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDownload();
            }}
            aria-label={`Download ${invoice.number} as PDF`}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-[background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.97]"
          >
            {downloading ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function InvoiceList({ initialSearch = '' }: { initialSearch?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(initialSearch);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [sortKey, setSortKey] = useState<SortKey>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [activeRowIndex, setActiveRowIndex] = useState<number>(-1);
  const [inspectedInvoice, setInspectedInvoice] = useState<Invoice | null>(null);
  const [inspectorMode, setInspectorMode] = useState<'2d' | '3d'>('2d');
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [rotatingShareId, setRotatingShareId] = useState<string | null>(null);
  const [revokingShareId, setRevokingShareId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const query = useQuery({
    queryKey: ['invoices', { tab, page, q: debouncedSearch }],
    queryFn: () => {
      const params = new URLSearchParams({ status: tab, page: String(page), limit: '10' });
      if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
      return apiFetch<InvoiceListResponse>(`/api/invoices?${params}`);
    },
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, tab]);

  useEffect(() => {
    setActiveRowIndex(-1);
  }, [page, debouncedSearch, tab]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['invoices-rail'] });
    queryClient.invalidateQueries({ queryKey: ['clients'] });
  };

  const markPaid = useMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch<{ invoice?: Invoice }>(`/api/invoices/${invoiceId}/mark-paid`, { method: 'POST' }),
    onMutate: (invoiceId) => setPayingId(invoiceId),
    onSuccess: (_data, invoiceId) => {
      invalidate();
      const invoice = query.data?.invoices.find((item) => item.id === invoiceId);
      if (inspectedInvoice?.id === invoiceId) {
        setInspectedInvoice((prev) =>
          prev ? { ...prev, status: 'paid', pastDue: false } : null,
        );
      }
      toast({
        title: 'Invoice marked paid',
        description: invoice ? `${invoice.number} is settled.` : undefined,
        variant: 'success',
      });
    },
    onError: (error) =>
      toast({
        title: 'Could not update invoice',
        description: errorMessage(error),
        variant: 'error',
      }),
    onSettled: () => setPayingId(null),
  });

  const remove = useMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch(`/api/invoices/${invoiceId}`, { method: 'DELETE' }),
    onSuccess: (_data, invoiceId) => {
      const removed = deleteTarget;
      setDeleteTarget(null);
      if (inspectedInvoice?.id === invoiceId) setInspectedInvoice(null);
      if (query.data?.invoices.length === 1 && page > 1) setPage((value) => value - 1);
      invalidate();
      toast({
        title: 'Invoice deleted',
        description: removed ? `${removed.number} was removed.` : undefined,
      });
    },
    onError: (error) =>
      toast({
        title: 'Could not delete invoice',
        description: errorMessage(error),
        variant: 'error',
      }),
  });

  const download = async (invoice: Invoice) => {
    setDownloadingId(invoice.id);
    try {
      await downloadInvoicePdf(invoice.id, invoice.number);
    } catch (error) {
      toast({ title: 'Download failed', description: errorMessage(error), variant: 'error' });
    } finally {
      setDownloadingId(null);
    }
  };

  const copyShareLink = async (invoice: Invoice) => {
    if (invoice.status === 'draft') return;
    setSharingId(invoice.id);
    try {
      let token = invoice.publicToken;
      if (!token) {
        const result = await apiFetch<{ publicToken: string }>(`/api/invoices/${invoice.id}/share`, {
          method: 'POST',
        });
        token = result.publicToken;
        setInspectedInvoice((prev) =>
          prev && prev.id === invoice.id ? { ...prev, publicToken: token } : prev,
        );
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: ['invoice', invoice.id] });
      }
      const shareUrl = `${window.location.origin}/p/${token}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareId(invoice.id);
      window.setTimeout(() => {
        setCopiedShareId((current) => (current === invoice.id ? null : current));
      }, 1800);
      toast({
        title: 'Share link copied',
        description: 'Anyone with this link can view and download the invoice.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Could not copy share link',
        description: errorMessage(error),
        variant: 'error',
      });
    } finally {
      setSharingId(null);
    }
  };

  const rotateShareLink = async (invoice: Invoice) => {
    if (invoice.status === 'draft') return;
    setRotatingShareId(invoice.id);
    try {
      const result = await apiFetch<{ publicToken: string }>(
        `/api/invoices/${invoice.id}/share/rotate`,
        { method: 'POST' },
      );
      setInspectedInvoice((prev) =>
        prev && prev.id === invoice.id ? { ...prev, publicToken: result.publicToken } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice', invoice.id] });
      const shareUrl = `${window.location.origin}/p/${result.publicToken}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShareId(invoice.id);
        window.setTimeout(() => {
          setCopiedShareId((current) => (current === invoice.id ? null : current));
        }, 1800);
        toast({
          title: 'Share link rotated & copied',
          description: 'Previous public links no longer work.',
          variant: 'success',
        });
      } catch {
        toast({
          title: 'Share link rotated',
          description: 'Previous public links no longer work.',
          variant: 'success',
        });
      }
    } catch (error) {
      toast({
        title: 'Could not rotate share link',
        description: errorMessage(error),
        variant: 'error',
      });
    } finally {
      setRotatingShareId(null);
    }
  };

  const revokeShareLink = async (invoice: Invoice) => {
    setRevokingShareId(invoice.id);
    try {
      await apiFetch(`/api/invoices/${invoice.id}/share`, { method: 'DELETE' });
      setInspectedInvoice((prev) =>
        prev && prev.id === invoice.id ? { ...prev, publicToken: undefined } : prev,
      );
      setCopiedShareId((current) => (current === invoice.id ? null : current));
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice', invoice.id] });
      toast({
        title: 'Share link revoked',
        description: 'This invoice is no longer publicly accessible.',
      });
    } catch (error) {
      toast({
        title: 'Could not revoke share link',
        description: errorMessage(error),
        variant: 'error',
      });
    } finally {
      setRevokingShareId(null);
    }
  };

  const handleExportGstr1Csv = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      const allInvoices: Invoice[] = [];
      let nextPage = 1;
      let totalPages = 1;
      do {
        const params = new URLSearchParams({
          status: tab,
          page: String(nextPage),
          limit: '100',
        });
        if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
        const res = await apiFetch<InvoiceListResponse>(`/api/invoices?${params}`);
        allInvoices.push(...res.invoices);
        totalPages = Math.max(1, res.pagination.totalPages);
        nextPage += 1;
      } while (nextPage <= totalPages);

      if (allInvoices.length === 0) {
        toast({ title: 'Nothing to export', description: 'No invoices match this filter.' });
        return;
      }
      exportGstr1Csv(allInvoices);
      toast({
        title: 'GSTR-1 CSV exported',
        description: `${allInvoices.length} ${allInvoices.length === 1 ? 'invoice' : 'invoices'} downloaded.`,
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Export failed',
        description: errorMessage(error),
        variant: 'error',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const data = query.data;
  const counts = data?.counts;
  const pagination = data?.pagination;
  const invoices = useMemo(() => data?.invoices ?? [], [data?.invoices]);
  const hasFilters = Boolean(debouncedSearch.trim()) || tab !== 'all';

  const sortedInvoices = useMemo(() => {
    if (!sortKey) return invoices;
    const copy = [...invoices];
    copy.sort((a, b) => {
      const delta =
        sortKey === 'due'
          ? a.dueDate.localeCompare(b.dueDate)
          : a.totalPaise - b.totalPaise;
      return sortDir === 'asc' ? delta : -delta;
    });
    return copy;
  }, [invoices, sortKey, sortDir]);

  const toggleSort = (key: 'due' | 'amount') => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey(null);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        Boolean(target?.isContentEditable) ||
        Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));
      const hasOtherOpenDialog = Array.from(
        document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
      ).some(
        (el) =>
          el !== inspectorRef.current &&
          el.getAttribute('aria-hidden') !== 'true' &&
          !el.closest('[aria-hidden="true"]'),
      );

      if (deleteTarget || hasOtherOpenDialog) return;

      if (event.key === 'Escape' && inspectedInvoice) {
        event.preventDefault();
        setInspectedInvoice(null);
        return;
      }

      if (isTyping || inspectedInvoice) return;

      if (event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        router.push('/invoices/new');
      } else if (event.key === 'ArrowDown' && sortedInvoices.length > 0) {
        event.preventDefault();
        setActiveRowIndex((prev) => Math.min(prev + 1, sortedInvoices.length - 1));
      } else if (event.key === 'ArrowUp' && sortedInvoices.length > 0) {
        event.preventDefault();
        setActiveRowIndex((prev) => Math.max(prev - 1, 0));
      } else if (
        event.key === 'Enter' &&
        !inspectedInvoice &&
        activeRowIndex >= 0 &&
        sortedInvoices[activeRowIndex]
      ) {
        event.preventDefault();
        setInspectedInvoice(sortedInvoices[activeRowIndex]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRowIndex, deleteTarget, inspectedInvoice, router, sortedInvoices]);

  const billedPaise = data?.totals?.billedPaise ?? 0;
  const collectedPaise = data?.totals?.collectedPaise ?? 0;

  const sheet3DProps = useMemo(
    () =>
      inspectedInvoice
        ? toPaperSheetProps(
            inspectedInvoice,
            user?.business ?? EMPTY_BUSINESS,
            user?.bank ?? EMPTY_BANK,
          )
        : null,
    [inspectedInvoice, user?.bank, user?.business],
  );

  return (
    <div className="ledger-in space-y-6">
      <header className="relative overflow-hidden border-b border-line pb-6">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[52%] overflow-hidden opacity-65 [mask-image:linear-gradient(to_left,black_30%,transparent)] md:block"
          aria-hidden
        >
          <HeroDraftingPlane />
        </div>

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-[40px] leading-[0.95] tracking-[-0.02em] text-ink sm:text-[48px]">
              Invoices
            </h1>
            <p className="mono-num mt-2.5 text-xs text-muted">
              {counts ? (
                <>
                  {counts.all} {counts.all === 1 ? 'invoice' : 'invoices'} /{' '}
                  {formatMoney(billedPaise)} billed / {formatMoney(collectedPaise)} collected /{' '}
                  {counts.pastDue > 0 ? (
                    <span className="font-medium text-overdue">{counts.pastDue} past due</span>
                  ) : (
                    '0 past due'
                  )}
                </>
              ) : (
                'Track drafts, open balances, and settled invoices.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={handleExportGstr1Csv}
              loading={exportingCsv}
              disabled={invoices.length === 0 || exportingCsv}
              icon={!exportingCsv ? <Download className="h-3.5 w-3.5" /> : undefined}
            >
              Export GSTR-1 CSV
            </Button>
            <Link
              href="/invoices/new"
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-xs font-medium text-on-primary transition-[background-color,border-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:border-primary-hover hover:bg-primary-hover active:scale-[0.97]"
            >
              <Plus className="h-3.5 w-3.5" />
              New invoice
              <kbd className="mono-num ml-0.5 rounded border border-current/25 px-1 text-[10px] opacity-80">
                N
              </kbd>
            </Link>
          </div>
        </div>
      </header>

      <section aria-label="Invoice ledger">
        <div className="flex flex-col gap-3 border-b border-line pb-2 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="scrollbar-thin flex items-center gap-5 overflow-x-auto"
            role="tablist"
            aria-label="Filter invoices by status"
          >
            {TABS.map((item) => {
              const active = tab === item.key;
              const count = countFor(item.key, counts);
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.key)}
                  className={cn(
                    '-mb-[9px] inline-flex shrink-0 items-center gap-1.5 border-b-[1.5px] pb-2.5 text-xs font-medium transition-[color,border-color] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40',
                    active
                      ? 'border-ink text-ink'
                      : 'border-transparent text-muted hover:text-ink',
                  )}
                >
                  {item.label}
                  {count !== null && (
                    <span className="mono-num text-[11px] text-subtle">{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {query.isFetching && !query.isPending && (
              <LoaderCircle
                className="h-3.5 w-3.5 animate-spin text-subtle"
                aria-label="Refreshing invoices"
              />
            )}
            <div className="relative flex items-center lg:w-[260px]">
              <Search className="pointer-events-none h-3.5 w-3.5 shrink-0 text-subtle" />
              <input
                ref={searchInputRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search number, client, project"
                aria-label="Search invoices"
                className="h-8 w-full bg-transparent pl-2 pr-7 text-xs text-ink placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-0 flex h-6 w-6 items-center justify-center rounded text-subtle transition-colors duration-150 hover:bg-surface hover:text-ink"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : (
                <kbd className="mono-num pointer-events-none absolute right-0 rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle">
                  /
                </kbd>
              )}
            </div>
          </div>
        </div>

        {query.isPending ? (
          <TableSkeleton />
        ) : query.isError && !data ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <p className="text-[13px] font-semibold text-ink">Invoices could not load</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-muted">
              {errorMessage(query.error)}
            </p>
            <Button size="sm" className="mt-4" onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        ) : sortedInvoices.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" strokeWidth={1.7} />}
            title={hasFilters ? 'No invoices match these filters' : 'No invoices yet'}
            description={
              hasFilters
                ? 'Try a different status or search term. Your filters stay local to this view.'
                : 'Raise your first invoice, save it as a draft, and send it when the work is ready.'
            }
            action={
              hasFilters ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setTab('all');
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Link
                  href="/invoices/new"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-on-primary transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-primary-hover active:scale-[0.97]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create invoice
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="hidden lg:block" role="table" aria-label="Invoices">
              <div
                role="row"
                className="ledger-grid grid grid-cols-[92px_minmax(0,1.5fr)_minmax(0,1.25fr)_74px_104px_120px] items-center border-b border-line px-4 py-2.5 text-[11px] font-medium text-subtle"
              >
                <span role="columnheader">Number</span>
                <span role="columnheader">Description</span>
                <span role="columnheader">Client</span>
                <span role="columnheader">
                  <button
                    type="button"
                    onClick={() => toggleSort('due')}
                    className="inline-flex items-center gap-1 transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                  >
                    Due
                    {sortKey === 'due' ? (
                      sortDir === 'asc' ? (
                        <ArrowUp className="h-3 w-3 text-ink" />
                      ) : (
                        <ArrowDown className="h-3 w-3 text-ink" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 opacity-50" />
                    )}
                  </button>
                </span>
                <span role="columnheader">Status</span>
                <span role="columnheader" className="text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center justify-end gap-1 transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                  >
                    Amount
                    {sortKey === 'amount' ? (
                      sortDir === 'asc' ? (
                        <ArrowUp className="h-3 w-3 text-ink" />
                      ) : (
                        <ArrowDown className="h-3 w-3 text-ink" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 opacity-50" />
                    )}
                  </button>
                </span>
              </div>

              <div role="rowgroup">
                {sortedInvoices.map((invoice, index) => (
                  <InvoiceRow
                    key={invoice.id}
                    invoice={invoice}
                    selected={
                      index === activeRowIndex || inspectedInvoice?.id === invoice.id
                    }
                    downloading={downloadingId === invoice.id}
                    paying={payingId === invoice.id}
                    onInspect={() => {
                      setActiveRowIndex(index);
                      setInspectedInvoice(invoice);
                    }}
                    onMarkPaid={() => markPaid.mutate(invoice.id)}
                    onDownload={() => download(invoice)}
                  />
                ))}
              </div>
            </div>

            <div className="lg:hidden">
              {sortedInvoices.map((invoice, index) => (
                <InvoiceCard
                  key={invoice.id}
                  invoice={invoice}
                  downloading={downloadingId === invoice.id}
                  paying={payingId === invoice.id}
                  onInspect={() => {
                    setActiveRowIndex(index);
                    setInspectedInvoice(invoice);
                  }}
                  onMarkPaid={() => markPaid.mutate(invoice.id)}
                  onDownload={() => download(invoice)}
                />
              ))}
            </div>
          </>
        )}

        {pagination && sortedInvoices.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-line py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="mono-num text-[11px] text-muted" aria-live="polite">
              Showing {(pagination.page - 1) * pagination.limit + 1}–
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
              <span className="ml-3 hidden text-subtle xl:inline">
                ↑/↓ navigate · Enter inspect
              </span>
            </p>
            <nav className="flex items-center gap-1" aria-label="Invoice pages">
              <button
                type="button"
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                disabled={pagination.page <= 1}
                className="flex h-7 items-center rounded-md border border-line bg-paper px-2.5 text-[11px] font-medium text-ink transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Prev
              </button>
              {pageList(pagination.page, pagination.totalPages).map((item, index) =>
                item === 'gap' ? (
                  <span key={`gap-${index}`} className="px-1 text-[11px] text-subtle">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPage(item)}
                    aria-current={item === pagination.page ? 'page' : undefined}
                    className={cn(
                      'mono-num flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 text-[11px] font-medium transition-[background-color,border-color,color,transform] duration-[160ms] ease-[var(--ease-out)] active:scale-[0.97]',
                      item === pagination.page
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-transparent text-muted hover:border-line hover:bg-surface hover:text-ink',
                    )}
                  >
                    {item}
                  </button>
                ),
              )}
              <button
                type="button"
                onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))}
                disabled={pagination.page >= pagination.totalPages}
                className="flex h-7 items-center rounded-md border border-line bg-paper px-2.5 text-[11px] font-medium text-ink transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </nav>
          </div>
        )}
      </section>

      <div
        aria-hidden={!inspectedInvoice}
        style={{
          visibility: inspectedInvoice ? 'visible' : 'hidden',
          pointerEvents: inspectedInvoice ? 'auto' : 'none',
          transition: 'visibility 280ms var(--ease-drawer)',
        }}
        className="fixed inset-0 z-50 flex justify-end"
      >
        <div
          onClick={() => setInspectedInvoice(null)}
          style={{
            opacity: inspectedInvoice ? 1 : 0,
            transition: 'opacity 200ms var(--ease-out)',
          }}
          className="fixed inset-0 bg-scrim"
          aria-hidden
        />
        <aside
          ref={inspectorRef}
          role="dialog"
          aria-modal="true"
          aria-hidden={!inspectedInvoice}
          aria-label={inspectedInvoice ? `Inspect ${inspectedInvoice.number}` : 'Invoice inspector'}
          style={{
            transform: inspectedInvoice ? 'translateX(0)' : 'translateX(100%)',
            transition: 'transform 280ms var(--ease-drawer)',
          }}
          className="relative z-10 flex h-full w-full max-w-[560px] flex-col border-l border-line bg-paper shadow-[var(--shadow-pop)]"
        >
          {inspectedInvoice && (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="mono-num truncate text-sm font-semibold text-ink">
                    {inspectedInvoice.number}
                  </span>
                  <StatusBadge invoice={inspectedInvoice} />
                </div>

                <div className="flex items-center gap-2">
                  <div
                    className="inline-flex items-center rounded-md border border-line bg-surface p-0.5"
                    role="group"
                    aria-label="Preview mode"
                  >
                    <button
                      type="button"
                      onClick={() => setInspectorMode('2d')}
                      aria-pressed={inspectorMode === '2d'}
                      className={cn(
                        'rounded px-2 py-1 text-[11px] font-medium transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97]',
                        inspectorMode === '2d'
                          ? 'bg-paper text-ink shadow-[var(--shadow-card)]'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      2D A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectorMode('3d')}
                      aria-pressed={inspectorMode === '3d'}
                      className={cn(
                        'rounded px-2 py-1 text-[11px] font-medium transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97]',
                        inspectorMode === '3d'
                          ? 'bg-paper text-ink shadow-[var(--shadow-card)]'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      3D Sheet
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectedInvoice(null)}
                    aria-label="Close inspector"
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-line text-muted transition-[background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.97]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/50 px-5 py-2.5">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/invoices/${inspectedInvoice.id}/edit`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-paper px-2.5 text-xs font-medium text-ink transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface active:scale-[0.97]"
                  >
                    <Pencil className="h-3 w-3 text-muted" />
                    Edit
                  </Link>
                  <Button
                    size="sm"
                    onClick={() => copyShareLink(inspectedInvoice)}
                    loading={sharingId === inspectedInvoice.id}
                    disabled={
                      inspectedInvoice.status === 'draft' ||
                      rotatingShareId === inspectedInvoice.id ||
                      revokingShareId === inspectedInvoice.id
                    }
                    title={
                      inspectedInvoice.status === 'draft'
                        ? 'Open invoice before sharing'
                        : undefined
                    }
                    icon={
                      sharingId !== inspectedInvoice.id ? (
                        copiedShareId === inspectedInvoice.id ? (
                          <Check className="h-3 w-3 text-paid" />
                        ) : (
                          <Share2 className="h-3 w-3" />
                        )
                      ) : undefined
                    }
                    className="h-7 px-2.5"
                  >
                    {copiedShareId === inspectedInvoice.id ? 'Copied' : 'Share link'}
                  </Button>
                  {inspectedInvoice.publicToken && inspectedInvoice.status !== 'draft' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => rotateShareLink(inspectedInvoice)}
                        loading={rotatingShareId === inspectedInvoice.id}
                        disabled={
                          sharingId === inspectedInvoice.id ||
                          revokingShareId === inspectedInvoice.id
                        }
                        title="Generate a new share link and invalidate the old one"
                        icon={
                          rotatingShareId !== inspectedInvoice.id ? (
                            <RotateCw className="h-3 w-3" />
                          ) : undefined
                        }
                        className="h-7 px-2.5"
                      >
                        Rotate
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => revokeShareLink(inspectedInvoice)}
                        loading={revokingShareId === inspectedInvoice.id}
                        disabled={
                          sharingId === inspectedInvoice.id ||
                          rotatingShareId === inspectedInvoice.id
                        }
                        title="Disable the public share link"
                        icon={
                          revokingShareId !== inspectedInvoice.id ? (
                            <Link2Off className="h-3 w-3" />
                          ) : undefined
                        }
                        className="h-7 px-2.5"
                      >
                        Revoke
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    onClick={() => download(inspectedInvoice)}
                    loading={downloadingId === inspectedInvoice.id}
                    icon={<Download className="h-3 w-3" />}
                    className="h-7 px-2.5"
                  >
                    Download PDF
                  </Button>
                  {inspectedInvoice.status !== 'paid' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => markPaid.mutate(inspectedInvoice.id)}
                      loading={payingId === inspectedInvoice.id}
                      icon={<CheckCircle2 className="h-3 w-3" />}
                      className="h-7 px-2.5"
                    >
                      Mark paid
                    </Button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(inspectedInvoice)}
                  aria-label="Delete invoice"
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-danger transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-overdue-soft active:scale-[0.97]"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>

              <div className="drafting-mat flex-1 overflow-y-auto p-4 sm:p-5">
                {inspectorMode === '2d' ? (
                  <InvoicePreview
                    business={user?.business ?? EMPTY_BUSINESS}
                    bank={user?.bank ?? EMPTY_BANK}
                    invoice={{
                      number: inspectedInvoice.number,
                      project: inspectedInvoice.project,
                      issueDate: inspectedInvoice.issueDate,
                      dueDate: inspectedInvoice.dueDate,
                      status: inspectedInvoice.status,
                      pastDue: inspectedInvoice.pastDue,
                      gstMode: inspectedInvoice.gstMode,
                      notes: inspectedInvoice.notes,
                      signature: inspectedInvoice.signature,
                    }}
                    client={{
                      name: inspectedInvoice.client.name,
                      email: inspectedInvoice.client.email,
                      phone: inspectedInvoice.client.phone,
                      address: inspectedInvoice.client.address,
                      gstin: inspectedInvoice.client.gstin,
                    }}
                    items={inspectedInvoice.items}
                  />
                ) : (
                  <div className="space-y-2">
                    <div className="h-[540px] w-full overflow-hidden rounded border border-line bg-paper">
                      {sheet3DProps && <PaperSheet3D {...sheet3DProps} />}
                    </div>
                    <p className="mono-num text-center text-[11px] text-muted">
                      Drag to inspect 3D A4 sheet · {inspectedInvoice.number}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
        title="Delete this invoice?"
        description={
          deleteTarget
            ? `${deleteTarget.number} for ${deleteTarget.client.name} will be permanently removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete invoice"
        danger
        loading={remove.isPending}
      />
    </div>
  );
}
