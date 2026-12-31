'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  FilePlus2,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/auth-provider';
import {
  ClientFormModal,
  GSTIN_REGEX,
  detectStateFromGstin,
  resolveClientTaxProfile,
} from '@/components/clients/client-form-modal';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiFetch } from '@/lib/api';
import { escapeCsvCell, formatDate, formatMoney, formatMoneyCompact } from '@/lib/format';
import { errorMessage } from '@/lib/forms';
import type { Client, InvoiceListResponse } from '@/types';

const ClientTaxCard3D = dynamic(
  () => import('@/components/clients/client-tax-card-3d').then((m) => m.ClientTaxCard3D),
  { ssr: false },
);
const HeroDraftingPlane = dynamic(
  () => import('@/components/three/hero-drafting-plane').then((m) => m.HeroDraftingPlane),
  { ssr: false },
);

type RegimeFilter = 'all' | 'intra' | 'inter' | 'none';
type SortField = 'name' | 'billed';
type SortDir = 'asc' | 'desc';
type DossierMode = '2d' | '3d';

function RegimeGlyph({ regime }: { regime: 'intra' | 'inter' | 'none' }) {
  if (regime === 'intra') {
    return (
      <span className="mono-num inline-flex items-center gap-1.5 text-xs font-medium text-paid">
        <span className="inline-block h-[5px] w-[5px] rounded-[1px] bg-paid" />
        Intra · CGST
      </span>
    );
  }
  if (regime === 'inter') {
    return (
      <span className="mono-num inline-flex items-center gap-1.5 text-xs font-medium text-ink">
        <span className="inline-block h-[5px] w-[5px] rounded-[1px] bg-ink" />
        Inter · IGST
      </span>
    );
  }
  return (
    <span className="mono-num inline-flex items-center gap-1.5 text-xs text-subtle">
      <span className="inline-block h-[5px] w-[5px] rounded-[1px] border border-subtle" />
      Unregistered
    </span>
  );
}

export function ClientsView() {
  const { user } = useAuth();
  const studioGstin = user?.business.gstin?.trim().toUpperCase() || '';
  const studioDetected = detectStateFromGstin(studioGstin);
  const studioStateCode = studioDetected?.code ?? '29';
  const studioStateName = studioDetected?.name ?? 'Karnataka';
  const studioStateAbbr = studioDetected?.abbr ?? 'KA';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);
  const [regimeFilter, setRegimeFilter] = useState<RegimeFilter>('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  const [dossierClient, setDossierClient] = useState<Client | null>(null);
  const [dossierMode, setDossierMode] = useState<DossierMode>('2d');
  const [copiedGstinId, setCopiedGstinId] = useState<string | null>(null);

  // Inline dossier edit state
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editGstin, setEditGstin] = useState('');
  const [inlineError, setInlineError] = useState('');

  const searchRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const query = useQuery({
    queryKey: ['clients', debouncedSearch],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
      return apiFetch<{ clients: Client[] }>(`/api/clients?${params}`);
    },
    placeholderData: keepPreviousData,
  });

  const linkedInvoicesQuery = useQuery({
    queryKey: ['client-invoices', dossierClient?.id],
    queryFn: () => apiFetch<InvoiceListResponse>(`/api/invoices?clientId=${dossierClient!.id}&limit=25`),
    enabled: Boolean(dossierClient?.id),
  });

  const inlineSave = useMutation({
    mutationFn: (payload: { client: Client; email: string; phone: string; gstin: string; state: string }) =>
      apiFetch<{ client: Client }>(`/api/clients/${payload.client.id}`, {
        method: 'PUT',
        body: {
          name: payload.client.name,
          address: payload.client.address,
          website: payload.client.website,
          email: payload.email.trim(),
          phone: payload.phone.trim(),
          gstin: payload.gstin.trim().toUpperCase(),
          state: payload.state.trim(),
        },
      }),
    onSuccess: (data) => {
      setDossierClient((prev) =>
        prev
          ? {
              ...prev,
              ...data.client,
              invoiceCount: data.client.invoiceCount ?? prev.invoiceCount,
              billedPaise: data.client.billedPaise ?? prev.billedPaise,
            }
          : data.client,
      );
      setInlineError('');
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoices-rail'] });
      queryClient.invalidateQueries({ queryKey: ['client-invoices', data.client.id] });
      toast({ title: 'Client details updated', description: `${data.client.name} saved.`, variant: 'success' });
    },
    onError: (error) => {
      setInlineError(errorMessage(error));
    },
  });

  const remove = useMutation({
    mutationFn: (clientId: string) => apiFetch(`/api/clients/${clientId}`, { method: 'DELETE' }),
    onSuccess: () => {
      const removed = deleteTarget;
      setDeleteTarget(null);
      if (dossierClient?.id === removed?.id) {
        setDossierClient(null);
      }
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast({ title: 'Client deleted', description: removed ? `${removed.name} was removed.` : undefined });
    },
    onError: (error) =>
      toast({ title: 'Could not delete client', description: errorMessage(error), variant: 'error' }),
  });

  const allClients = query.data?.clients ?? [];

  const enrichedClients = useMemo(() => {
    return allClients.map((client) => ({
      client,
      tax: resolveClientTaxProfile(client, studioStateCode),
    }));
  }, [allClients, studioStateCode]);

  const counts = useMemo(() => {
    let gstinVerified = 0;
    let intra = 0;
    let inter = 0;
    let none = 0;
    let totalBilledPaise = 0;
    for (const item of enrichedClients) {
      if (item.tax.gstin) gstinVerified += 1;
      if (item.tax.regime === 'intra') intra += 1;
      else if (item.tax.regime === 'inter') inter += 1;
      else none += 1;
      totalBilledPaise += item.client.billedPaise ?? 0;
    }
    return {
      all: enrichedClients.length,
      gstinVerified,
      intra,
      inter,
      none,
      totalBilledPaise,
    };
  }, [enrichedClients]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enrichedClients.filter(({ client, tax }) => {
      if (regimeFilter !== 'all' && tax.regime !== regimeFilter) return false;
      if (!q) return true;
      return (
        client.name.toLowerCase().includes(q) ||
        client.email.toLowerCase().includes(q) ||
        client.website.toLowerCase().includes(q) ||
        tax.stateName.toLowerCase().includes(q) ||
        tax.gstin.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortField === 'name') {
        const cmp = a.client.name.localeCompare(b.client.name);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const cmp = (a.client.billedPaise ?? 0) - (b.client.billedPaise ?? 0);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [enrichedClients, regimeFilter, search, sortField, sortDir]);

  // Sync inline edit form when dossierClient changes or is updated via Full edit
  useEffect(() => {
    if (!dossierClient) return;
    setEditEmail(dossierClient.email ?? '');
    setEditPhone(dossierClient.phone ?? '');
    setEditGstin(dossierClient.gstin ?? '');
    setInlineError('');
  }, [dossierClient?.id, dossierClient?.email, dossierClient?.phone, dossierClient?.gstin]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset 3D/2D toggle only when opening a different client
  useEffect(() => {
    setDossierMode('2d');
  }, [dossierClient?.id]);

  // Keyboard navigation: ↑/↓, Enter, /, N, Esc
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInput =
        Boolean(target?.isContentEditable) ||
        Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));
      const hasOpenDialog = Array.from(
        document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
      ).some(
        (el) => el.getAttribute('aria-hidden') !== 'true' && !el.closest('[aria-hidden="true"]'),
      );

      if (event.key === 'Escape') {
        if (deleteTarget) {
          setDeleteTarget(null);
          return;
        }
        if (formOpen) {
          setFormOpen(false);
          setEditing(null);
          return;
        }
        if (hasOpenDialog && !dossierClient) return;
        if (dossierClient) {
          setDossierClient(null);
          return;
        }
        if (isInput && searchRef.current && target === searchRef.current) {
          searchRef.current.blur();
          return;
        }
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isInput || formOpen || deleteTarget || dossierClient || hasOpenDialog) return;

      if (event.key === '/') {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }

      if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        setEditing(null);
        setFormOpen(true);
        return;
      }

      if (event.key === 'ArrowDown' && filteredClients.length > 0) {
        event.preventDefault();
        setSelectedIndex((prev) => (prev < filteredClients.length - 1 ? prev + 1 : 0));
        return;
      }

      if (event.key === 'ArrowUp' && filteredClients.length > 0) {
        event.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredClients.length - 1));
        return;
      }

      if (event.key === 'Enter' && selectedIndex >= 0 && selectedIndex < filteredClients.length && !dossierClient) {
        event.preventDefault();
        setDossierClient(filteredClients[selectedIndex]!.client);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredClients, selectedIndex, dossierClient, formOpen, deleteTarget]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'billed' ? 'desc' : 'asc');
    }
  };

  const copyGstin = async (clientId: string, gstin: string) => {
    if (!gstin) return;
    try {
      await navigator.clipboard.writeText(gstin);
      setCopiedGstinId(clientId);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedGstinId((current) => (current === clientId ? null : current));
      }, 1400);
    } catch {
      toast({ title: 'Copy failed', description: 'Could not access clipboard.', variant: 'error' });
    }
  };

  const exportCsv = () => {
    const header = [
      'Client',
      'Domain',
      'Email',
      'Phone',
      'State Code',
      'State',
      'GSTIN',
      'Regime',
      'Invoices',
      'Lifetime Billed (INR)',
    ];
    const rows = filteredClients.map(({ client, tax }) => [
      client.name,
      client.website,
      client.email,
      client.phone,
      tax.stateCode || '—',
      tax.stateName || '—',
      tax.gstin || 'Unregistered',
      tax.regime === 'intra' ? 'Intra-state CGST+SGST' : tax.regime === 'inter' ? 'Inter-state IGST' : 'Unregistered',
      client.invoiceCount ?? 0,
      ((client.billedPaise ?? 0) / 100).toFixed(2),
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'invo-clients-directory.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: 'Directory CSV exported', description: `${filteredClients.length} client records downloaded.` });
  };

  const handleInlineSave = (event: React.FormEvent) => {
    event.preventDefault();
    if (!dossierClient) return;
    const cleanGstin = editGstin.trim().toUpperCase();
    if (cleanGstin && !GSTIN_REGEX.test(cleanGstin)) {
      setInlineError('Enter a valid 15-character Indian GSTIN (e.g. 29ABCDE1234F1Z5).');
      return;
    }
    const detected = detectStateFromGstin(cleanGstin);
    const nextState = detected?.name ?? dossierClient.state;
    setInlineError('');
    inlineSave.mutate({
      client: dossierClient,
      email: editEmail,
      phone: editPhone,
      gstin: cleanGstin,
      state: nextState,
    });
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const dossierTax = dossierClient ? resolveClientTaxProfile(dossierClient, studioStateCode) : null;
  const dossierLinkedInvoices = useMemo(() => {
    const raw = linkedInvoicesQuery.data?.invoices ?? [];
    if (!dossierClient) return [];
    return raw.filter((inv) => inv.client?.id === dossierClient.id);
  }, [linkedInvoicesQuery.data, dossierClient]);

  const dossierHasInvoices = (dossierClient?.invoiceCount ?? 0) > 0 || dossierLinkedInvoices.length > 0;
  const dossierInvoiceCount = Math.max(dossierClient?.invoiceCount ?? 0, dossierLinkedInvoices.length);

  return (
    <div className="ledger-in">
      {/* Editorial Header Band */}
      <section className="relative overflow-hidden border-b border-line pb-6 pt-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[56%] overflow-hidden opacity-75 [mask-image:radial-gradient(ellipse_at_70%_50%,#000_25%,transparent_75%)] md:block"
        >
          <HeroDraftingPlane />
        </div>

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="micro-label">
              Directory · Origin State {studioStateCode} ({studioStateName})
            </p>
            <h1 className="font-display mt-2 text-[44px] leading-[0.95] tracking-[-0.02em] text-ink sm:text-[52px]">
              Clients
            </h1>
            <p className="mono-num mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
              <span>{counts.all} accounts</span>
              <span className="text-line-strong">/</span>
              <span>{counts.gstinVerified} GSTIN verified</span>
              <span className="text-line-strong">/</span>
              <span className="text-paid">{counts.intra} intra-state</span>
              <span className="text-line-strong">/</span>
              <span>{counts.inter} inter-state</span>
              <span className="text-line-strong">/</span>
              <span className="font-medium text-ink">
                {formatMoneyCompact(counts.totalBilledPaise)} lifetime billed
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={exportCsv}
              disabled={filteredClients.length === 0}
              data-cursor="CSV"
              icon={<Download className="h-3.5 w-3.5" />}
            >
              Export directory CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={openCreate}
              data-cursor="New"
              icon={<Plus className="h-3.5 w-3.5" />}
            >
              Add client (N)
            </Button>
          </div>
        </div>
      </section>

      {/* Flush Control Bar */}
      <div className="flex flex-col justify-between gap-3 border-b border-line py-2.5 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-5" role="tablist" aria-label="Filter clients by tax regime">
          {(
            [
              { id: 'all', label: 'All', count: counts.all },
              { id: 'intra', label: 'Intra-state', count: counts.intra },
              { id: 'inter', label: 'Inter-state', count: counts.inter },
              { id: 'none', label: 'No GSTIN', count: counts.none },
            ] as const
          ).map((tab) => {
            const active = regimeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setRegimeFilter(tab.id);
                  setSelectedIndex(-1);
                }}
                className={`-mb-[11px] inline-flex items-center gap-1.5 border-b-[1.5px] pb-2.5 text-xs font-medium transition-[color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40 motion-reduce:transform-none ${
                  active
                    ? 'border-ink text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className="mono-num text-xs text-subtle">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {query.isFetching && !query.isPending && (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin text-subtle" aria-label="Refreshing clients" />
          )}
          <div className="relative flex w-full items-center md:w-72">
            <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-subtle" />
            <input
              ref={searchRef}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setSelectedIndex(-1);
              }}
              placeholder="Filter by name, email, state, GSTIN... (/)"
              aria-label="Filter clients"
              className="h-8 w-full rounded bg-transparent pl-7 pr-7 text-xs text-ink transition-colors duration-150 placeholder:text-subtle focus:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear filter"
                className="absolute right-1 flex h-6 w-6 items-center justify-center rounded text-subtle transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40 motion-reduce:transform-none"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Directory Grid */}
      {query.isPending ? (
        <div className="mt-2">
          <TableSkeleton rows={5} />
        </div>
      ) : query.isError ? (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink">Clients could not load</p>
          <p className="mt-1 max-w-sm text-xs leading-5 text-muted">{errorMessage(query.error)}</p>
          <Button size="sm" className="mt-4" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      ) : filteredClients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" strokeWidth={1.7} />}
          title={search || regimeFilter !== 'all' ? 'No clients match this filter' : 'No clients yet'}
          description={
            search || regimeFilter !== 'all'
              ? 'Clear the search or switch back to All regimes to view every client.'
              : 'Add the people and companies you bill. Their details are reused across invoices.'
          }
          action={
            search || regimeFilter !== 'all' ? (
              <Button
                size="sm"
                onClick={() => {
                  setSearch('');
                  setRegimeFilter('all');
                }}
              >
                Reset filters
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={openCreate} icon={<Plus className="h-3.5 w-3.5" />}>
                Add your first client
              </Button>
            )
          }
        />
      ) : (
        <div className="border-b border-line">
          {/* Shared .client-grid Header */}
          <div className="client-grid border-b border-line bg-surface/50 px-3 py-2.5 text-xs font-medium text-subtle">
            <button
              type="button"
              onClick={() => toggleSort('name')}
              data-cursor="Sort"
              className="inline-flex items-center gap-1 text-left transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
            >
              <span>Client</span>
              {sortField === 'name' ? (
                sortDir === 'asc' ? (
                  <ArrowUp className="h-3 w-3 text-ink" />
                ) : (
                  <ArrowDown className="h-3 w-3 text-ink" />
                )
              ) : (
                <ArrowUpDown className="h-3 w-3 opacity-50" />
              )}
            </button>
            <div className="hidden md:block">Contact</div>
            <div className="hidden md:block">Place of supply &amp; GSTIN</div>
            <div className="hidden md:block">Tax regime</div>
            <button
              type="button"
              onClick={() => toggleSort('billed')}
              data-cursor="Sort"
              className="inline-flex items-center justify-end gap-1 text-right transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
            >
              <span>Billed / Inv</span>
              {sortField === 'billed' ? (
                sortDir === 'asc' ? (
                  <ArrowUp className="h-3 w-3 text-ink" />
                ) : (
                  <ArrowDown className="h-3 w-3 text-ink" />
                )
              ) : (
                <ArrowUpDown className="h-3 w-3 opacity-50" />
              )}
            </button>
          </div>

          {/* Shared .client-grid Rows */}
          <div className="divide-y divide-line/80">
            {filteredClients.map(({ client, tax }, index) => {
              const isSelected = index === selectedIndex || dossierClient?.id === client.id;
              const isCopied = copiedGstinId === client.id;
              return (
                <div
                  key={client.id}
                  data-cursor="Dossier"
                  onClick={() => {
                    setSelectedIndex(index);
                    setDossierClient(client);
                  }}
                  className={`ledger-row client-grid group cursor-pointer px-3 py-3.5 transition-colors duration-150 ${
                    isSelected ? 'bg-surface/80' : 'hover:bg-paper'
                  }`}
                >
                  {/* Col 1: Client (No circle avatars) */}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{client.name}</p>
                    <p className="mono-num mt-0.5 truncate text-xs text-subtle">
                      {client.website || 'No website'}
                    </p>
                  </div>

                  {/* Col 2: Contact */}
                  <div className="hidden min-w-0 md:block">
                    <p className="truncate text-xs text-ink">{client.email || '—'}</p>
                    <p className="mono-num mt-0.5 truncate text-xs text-muted">
                      {client.phone || 'No phone'}
                    </p>
                  </div>

                  {/* Col 3: Place of Supply & Full 15-char Click-to-Copy GSTIN */}
                  <div className="hidden min-w-0 md:block">
                    <p className="truncate text-xs text-ink">
                      {tax.stateName
                        ? tax.stateCode
                          ? `${tax.stateName} (${tax.stateCode})`
                          : tax.stateName
                        : 'Place of supply unset'}
                    </p>
                    {tax.gstin ? (
                      <button
                        type="button"
                        data-cursor="Copy"
                        onClick={(event) => {
                          event.stopPropagation();
                          copyGstin(client.id, tax.gstin);
                        }}
                        className="mono-num mt-0.5 inline-flex items-center gap-1.5 rounded text-xs text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                        title="Click to copy GSTIN"
                      >
                        <span>{tax.gstin}</span>
                        <span className="inline-flex items-center gap-0.5 text-xs text-subtle opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3 text-paid" />
                              <span className="text-paid">Copied</span>
                            </>
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </span>
                      </button>
                    ) : (
                      <p className="mono-num mt-0.5 text-xs text-subtle">No GSTIN on file</p>
                    )}
                  </div>

                  {/* Col 4: Tax Regime */}
                  <div className="hidden md:block">
                    <RegimeGlyph regime={tax.regime} />
                  </div>

                  {/* Col 5: Billed / Inv (hover swaps invoice count for DRAFT · INSPECT) */}
                  <div className="text-right">
                    <p className="mono-num text-sm font-medium text-ink">
                      {formatMoneyCompact(client.billedPaise ?? 0)}
                    </p>
                    <div className="mt-0.5 flex items-center justify-end">
                      <span className="mono-num text-xs text-subtle group-hover:hidden">
                        {client.invoiceCount ?? 0}{' '}
                        {(client.invoiceCount ?? 0) === 1 ? 'invoice' : 'invoices'}
                      </span>
                      <span className="mono-num hidden items-center gap-2 text-xs font-medium text-ink group-hover:inline-flex">
                        <Link
                          href={`/invoices/new?clientId=${client.id}`}
                          onClick={(event) => event.stopPropagation()}
                          data-cursor="Draft"
                          className="text-paid hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                        >
                          Draft
                        </Link>
                        <span className="text-line-strong">·</span>
                        <span>Inspect</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="mt-3 text-xs leading-5 text-subtle">
        Clients with invoices cannot be deleted. Delete or reassign those invoices first so billing
        history stays intact.
      </p>

      {/* 540px Slide-Over Client Dossier Inspector */}
      <div
        className={`fixed inset-0 z-50 transition-[visibility] duration-300 ${
          dossierClient ? 'visible' : 'invisible pointer-events-none'
        }`}
        aria-hidden={!dossierClient}
      >
        <div
          onClick={() => setDossierClient(null)}
          className={`absolute inset-0 bg-scrim transition-opacity duration-300 ease-[var(--ease-out)] motion-reduce:transition-none ${
            dossierClient ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          role="dialog"
          aria-modal="true"
          aria-hidden={!dossierClient}
          aria-label={dossierClient ? `${dossierClient.name} dossier` : 'Client dossier'}
          className={`absolute inset-y-0 right-0 flex w-full max-w-[540px] flex-col border-l border-line bg-paper shadow-[var(--shadow-pop)] transition-transform duration-300 ease-[var(--ease-drawer)] motion-reduce:transition-none ${
            dossierClient ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {dossierClient && dossierTax && (
            <>
              {/* Top Action Bar */}
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-ink">
                      {dossierClient.name}
                    </h2>
                    {dossierTax.stateCode && (
                      <span className="mono-num shrink-0 rounded border border-line bg-surface px-1.5 py-0.5 text-xs text-muted">
                        {dossierTax.stateCode} {dossierTax.stateAbbr}
                      </span>
                    )}
                  </div>
                  <p className="mono-num mt-0.5 text-xs text-muted">
                    Supply route: {studioStateCode} {studioStateAbbr} →{' '}
                    {dossierTax.stateCode ? `${dossierTax.stateCode} ${dossierTax.stateAbbr}` : 'Unset'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/invoices/new?clientId=${dossierClient.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-xs font-medium text-on-primary transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40 motion-reduce:transform-none"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Draft invoice
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDossierClient(null)}
                    aria-label="Close dossier"
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-muted transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40 motion-reduce:transform-none"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Dossier Body */}
              <div className="scrollbar-thin flex-1 space-y-6 overflow-y-auto p-5">
                {/* 2D Dossier | 3D Card Toggle on .drafting-mat */}
                <section className="drafting-mat rounded-lg border border-line p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="micro-label">GST supply profile</span>
                    <div className="inline-flex rounded-md border border-line bg-paper p-0.5">
                      <button
                        type="button"
                        onClick={() => setDossierMode('2d')}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/40 ${
                          dossierMode === '2d' ? 'bg-ink text-on-primary' : 'text-muted hover:text-ink'
                        }`}
                      >
                        2D Dossier
                      </button>
                      <button
                        type="button"
                        onClick={() => setDossierMode('3d')}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/40 ${
                          dossierMode === '3d' ? 'bg-ink text-on-primary' : 'text-muted hover:text-ink'
                        }`}
                      >
                        3D Card
                      </button>
                    </div>
                  </div>

                  {dossierMode === '3d' ? (
                    <ClientTaxCard3D
                      clientName={dossierClient.name}
                      domain={dossierClient.website}
                      email={dossierClient.email}
                      phone={dossierClient.phone}
                      gstin={dossierTax.gstin}
                      stateName={dossierTax.stateName}
                      stateCode={dossierTax.stateCode}
                      studioStateCode={studioStateCode}
                      regime={dossierTax.regime}
                      billedLabel={formatMoneyCompact(dossierClient.billedPaise ?? 0)}
                      invoiceCount={dossierInvoiceCount}
                    />
                  ) : (
                    <div className="rounded-lg border border-line bg-paper p-4">
                      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                        <div>
                          <p className="text-sm font-semibold text-ink">{dossierClient.name}</p>
                          <p className="mono-num text-xs text-muted">
                            {dossierClient.website || 'No domain'}
                          </p>
                        </div>
                        <RegimeGlyph regime={dossierTax.regime} />
                      </div>

                      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <dt className="micro-label">15-char GSTIN</dt>
                          <dd className="mt-1">
                            {dossierTax.gstin ? (
                              <button
                                type="button"
                                onClick={() => copyGstin(dossierClient.id, dossierTax.gstin)}
                                className="mono-num inline-flex items-center gap-1.5 font-medium text-ink hover:text-paid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                              >
                                <span>{dossierTax.gstin}</span>
                                {copiedGstinId === dossierClient.id ? (
                                  <Check className="h-3 w-3 text-paid" />
                                ) : (
                                  <Copy className="h-3 w-3 text-subtle" />
                                )}
                              </button>
                            ) : (
                              <span className="mono-num text-subtle">Unregistered</span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="micro-label">Place of supply</dt>
                          <dd className="mt-1 text-xs font-medium text-ink">
                            {dossierTax.stateName
                              ? dossierTax.stateCode
                                ? `${dossierTax.stateName} (${dossierTax.stateCode})`
                                : dossierTax.stateName
                              : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="micro-label">Billing email</dt>
                          <dd className="mt-1 truncate text-xs text-ink">
                            {dossierClient.email || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="micro-label">Phone</dt>
                          <dd className="mono-num mt-1 text-xs text-ink">
                            {dossierClient.phone || '—'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </section>

                {/* Inline Account Details Form */}
                <section className="rounded-lg border border-line bg-paper p-4">
                  <h3 className="text-xs font-semibold text-ink">Quick edit contact &amp; GSTIN</h3>
                  <form onSubmit={handleInlineSave} className="mt-3 space-y-3" noValidate>
                    {inlineError && (
                      <p className="rounded border border-overdue-border bg-overdue-soft px-3 py-2 text-xs text-overdue">
                        {inlineError}
                      </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1 text-xs font-medium text-ink">
                        <span>Billing email</span>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="accounts@client.com"
                          className="h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink focus:border-primary focus:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-ink">
                        <span>Phone</span>
                        <input
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="+91 98450 11223"
                          className="mono-num h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink focus:border-primary focus:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                        />
                      </label>
                    </div>
                    <label className="grid gap-1 text-xs font-medium text-ink">
                      <span>15-char GSTIN</span>
                      <input
                        value={editGstin}
                        maxLength={15}
                        onChange={(e) => setEditGstin(e.target.value.toUpperCase())}
                        placeholder="29ABCDE1234F1Z5"
                        className="mono-num h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink focus:border-primary focus:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                      />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <button
                        type="button"
                        disabled={dossierHasInvoices}
                        onClick={() => setDeleteTarget(dossierClient)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium text-overdue transition-[background-color,opacity,transform] duration-150 hover:bg-overdue-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40 motion-reduce:transform-none"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {dossierHasInvoices
                          ? `Delete locked (${dossierInvoiceCount} ${dossierInvoiceCount === 1 ? 'invoice' : 'invoices'})`
                          : 'Delete client'}
                      </button>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(dossierClient);
                            setFormOpen(true);
                          }}
                        >
                          Full edit
                        </Button>
                        <Button type="submit" size="sm" variant="primary" loading={inlineSave.isPending}>
                          Save changes
                        </Button>
                      </div>
                    </div>
                  </form>
                </section>

                {/* Linked Invoices Ledger */}
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-ink">Linked invoices</h3>
                    <span className="mono-num text-xs text-subtle">{dossierInvoiceCount} total</span>
                  </div>
                  <div className="divide-y divide-line rounded-lg border border-line bg-paper">
                    {linkedInvoicesQuery.isPending ? (
                      <div className="px-4 py-6 text-center text-xs text-muted">Loading invoices...</div>
                    ) : dossierLinkedInvoices.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-muted">
                        No invoices billed to {dossierClient.name} yet.
                      </div>
                    ) : (
                      dossierLinkedInvoices.map((inv) => (
                          <Link
                            key={inv.id}
                            href={`/invoices/${inv.id}/edit`}
                            className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="mono-num text-xs font-medium text-ink">{inv.number}</span>
                                <StatusBadge invoice={inv} />
                              </div>
                              <p className="mt-0.5 truncate text-xs text-muted">
                                {inv.project || 'Untitled project'} · Due {formatDate(inv.dueDate)}
                              </p>
                            </div>
                            <span className="mono-num shrink-0 text-xs font-semibold text-ink">
                              {formatMoney(inv.totalPaise)}
                            </span>
                          </Link>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
        </aside>
      </div>

      <ClientFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        client={editing}
        studioStateCode={studioStateCode}
        onSaved={(saved) => {
          if (dossierClient?.id === saved.id) {
            setDossierClient((prev) => (prev ? { ...prev, ...saved } : saved));
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
        title="Delete this client?"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be permanently removed from your directory. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete client"
        danger
        loading={remove.isPending}
      />
    </div>
  );
}
