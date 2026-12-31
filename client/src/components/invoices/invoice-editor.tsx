'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  Download,
  Eye,
  FileText,
  Link2Off,
  LoaderCircle,
  PencilLine,
  Plus,
  ReceiptText,
  RotateCw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormBanner } from '@/components/auth/auth-heading';
import { useAuth } from '@/components/auth-provider';
import { ClientFormModal } from '@/components/clients/client-form-modal';
import { AccordionSection } from '@/components/invoices/accordion-section';
import { AiDraftBar, type AiParsedDraft } from '@/components/invoices/ai-draft-bar';
import { ClientCombobox } from '@/components/invoices/client-combobox';
import { InvoicePreview } from '@/components/invoices/invoice-preview';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { apiFetch, downloadInvoicePdf } from '@/lib/api';
import { calculatePreviewTotals } from '@/lib/calc';
import { cn } from '@/lib/cn';
import { addDaysIso, EMPTY_BANK, EMPTY_BUSINESS, formatMoney, todayIso } from '@/lib/format';
import { applyServerErrors, errorMessage } from '@/lib/forms';
import { invoiceFormSchema, type InvoiceFormValues } from '@/lib/schemas';
import type {
  Client,
  GstMode,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
} from '@/types';

const DEFAULT_ITEM = {
  description: '',
  hsnSac: '',
  quantity: 1,
  rate: 0,
  gstRate: 18,
};

function toFormValues(invoice: Invoice, fallbackSignature: string): InvoiceFormValues {
  return {
    clientId: invoice.client.id,
    number: invoice.number,
    project: invoice.project,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    gstMode: invoice.gstMode,
    notes: invoice.notes,
    signature: invoice.signature || fallbackSignature,
    items: invoice.items.map((item) => ({
      description: item.description,
      hsnSac: item.hsnSac,
      quantity: item.quantity,
      rate: item.ratePaise / 100,
      gstRate: item.gstRate,
    })),
  };
}

function toPreviewItems(values: InvoiceFormValues): InvoiceItem[] {
  return values.items.map((item) => ({
    description: item.description ?? '',
    hsnSac: item.hsnSac ?? '',
    quantity: Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : 0,
    ratePaise: Math.max(0, Math.round((Number(item.rate) || 0) * 100)),
    gstRate: Number(item.gstRate) || 0,
  }));
}

function EditorSkeleton() {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px] 2xl:grid-cols-[minmax(0,1fr)_480px]">
      <div className="space-y-3">
        <Skeleton className="h-7 w-40" />
        <div className="rounded-lg border border-line bg-paper p-4">
          <Skeleton className="h-4 w-32" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
          <Skeleton className="mt-4 h-24 w-full" />
        </div>
      </div>
      <Skeleton className="hidden h-[560px] w-full xl:block" />
    </div>
  );
}

export function InvoiceEditor({
  invoiceId,
  initialClientId,
}: {
  invoiceId?: string;
  initialClientId?: string;
}) {
  const isEdit = Boolean(invoiceId);
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState('');
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [rotatingShare, setRotatingShare] = useState(false);
  const [revokingShare, setRevokingShare] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [publicToken, setPublicToken] = useState<string | undefined>(undefined);
  const [aiClientNotice, setAiClientNotice] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form');
  const [savedId, setSavedId] = useState<string | undefined>(invoiceId);
  const [currentStatus, setCurrentStatus] = useState<InvoiceStatus>('draft');
  const initialized = useRef<string | null>(null);
  const savedIdRef = useRef<string | undefined>(invoiceId);
  const savingRef = useRef(false);

  useEffect(() => {
    if (invoiceId) {
      savedIdRef.current = invoiceId;
      setSavedId(invoiceId);
    }
  }, [invoiceId]);

  const clientsQuery = useQuery({
    queryKey: ['clients', ''],
    queryFn: () => apiFetch<{ clients: Client[] }>('/api/clients'),
  });

  const invoiceQuery = useQuery({
    queryKey: ['invoice', invoiceId],
    queryFn: () => apiFetch<{ invoice: Invoice }>(`/api/invoices/${invoiceId}`),
    enabled: isEdit,
  });

  const nextNumberQuery = useQuery({
    queryKey: ['invoices', 'next-number'],
    queryFn: () => apiFetch<{ number: string }>('/api/invoices/next-number'),
    enabled: !isEdit,
  });

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      clientId: initialClientId ?? '',
      number: '',
      project: '',
      issueDate: todayIso(),
      dueDate: addDaysIso(
        user?.defaults?.paymentTerms === 'Net 7'
          ? 7
          : user?.defaults?.paymentTerms === 'Net 30'
            ? 30
            : 14,
      ),
      gstMode: 'intra',
      notes: '',
      signature: user?.business.signature || user?.name || '',
      items: [{ ...DEFAULT_ITEM, gstRate: user?.defaults?.defaultGstRate ?? DEFAULT_ITEM.gstRate }],
    },
  });

  const { fields, append, remove, replace } = useFieldArray({ control: form.control, name: 'items' });
  const values = form.watch();
  const clients = clientsQuery.data?.clients ?? [];
  const invoice = invoiceQuery.data?.invoice;

  useEffect(() => {
    if (!isEdit && nextNumberQuery.data && !form.getValues('number')) {
      const serverNumber = nextNumberQuery.data.number;
      const customPrefix = user?.defaults?.invoicePrefix?.trim().toUpperCase();
      const formatted =
        customPrefix && customPrefix !== 'INV' && serverNumber.startsWith('INV-')
          ? `${customPrefix}-${serverNumber.slice(4)}`
          : serverNumber;
      form.setValue('number', formatted);
    }
  }, [isEdit, nextNumberQuery.data, form, user?.defaults?.invoicePrefix]);

  useEffect(() => {
    if (!invoice || initialized.current === invoice.id) return;
    initialized.current = invoice.id;
    form.reset(toFormValues(invoice, user?.business.signature || user?.name || ''));
    savedIdRef.current = invoice.id;
    setSavedId(invoice.id);
    setCurrentStatus(invoice.status);
    setPublicToken(invoice.publicToken);
  }, [invoice, form, user?.name, user?.business.signature]);

  const save = useMutation({
    mutationFn: ({ data, status }: { data: InvoiceFormValues; status: InvoiceStatus }) => {
      const items = data.items.map((item) => ({
        description: item.description,
        hsnSac: item.hsnSac,
        quantity: Number(item.quantity),
        ratePaise: Math.round(Number(item.rate) * 100),
        gstRate: Number(item.gstRate),
      }));
      const payload = {
        client: data.clientId,
        number: data.number.trim() || undefined,
        project: data.project,
        issueDate: data.issueDate,
        dueDate: data.dueDate,
        items,
        gstMode: data.gstMode,
        notes: data.notes,
        signature: data.signature,
        status,
      };
      const targetId = invoiceId ?? savedIdRef.current ?? savedId;
      return apiFetch<{ invoice: Invoice }>(
        targetId ? `/api/invoices/${targetId}` : '/api/invoices',
        {
          method: targetId ? 'PUT' : 'POST',
          body: payload,
        },
      );
    },
    onSuccess: (data) => {
      savedIdRef.current = data.invoice.id;
      setSavedId(data.invoice.id);
      setCurrentStatus(data.invoice.status);
      setPublicToken(data.invoice.publicToken);
      queryClient.setQueryData(['invoice', data.invoice.id], data);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoices-rail'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client-invoices'] });
      if (!isEdit) {
        toast({
          title: data.invoice.status === 'draft' ? 'Draft saved' : 'Invoice created',
          description: `${data.invoice.number} is ready.`,
          variant: 'success',
        });
        router.replace(`/invoices/${data.invoice.id}/edit`);
      } else {
        toast({
          title: 'Invoice saved',
          description: `${data.invoice.number} · ${formatMoney(data.invoice.totalPaise)}`,
          variant: 'success',
        });
      }
    },
    onError: (error) => {
      const message = applyServerErrors<InvoiceFormValues>(error, form.setError);
      setBanner(message || 'Check the highlighted fields before saving.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onSettled: () => {
      savingRef.current = false;
    },
  });

  const submit = (status: InvoiceStatus) => {
    if (savingRef.current || save.isPending) return;
    setBanner('');
    form.handleSubmit(
      (data) => {
        if (savingRef.current) return;
        savingRef.current = true;
        save.mutate({ data, status });
      },
      () => {
        setBanner('Check the highlighted fields before saving.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    )();
  };

  const downloadPdf = async () => {
    if (!savedId) return;
    setDownloading(true);
    try {
      await downloadInvoicePdf(savedId, form.getValues('number') || 'invoice');
    } catch (error) {
      toast({ title: 'Download failed', description: errorMessage(error), variant: 'error' });
    } finally {
      setDownloading(false);
    }
  };

  const copyShareLink = async () => {
    if (!savedId || currentStatus === 'draft') return;
    setSharing(true);
    try {
      let token = publicToken;
      if (!token) {
        const result = await apiFetch<{ publicToken: string }>(`/api/invoices/${savedId}/share`, {
          method: 'POST',
        });
        token = result.publicToken;
        setPublicToken(token);
        queryClient.invalidateQueries({ queryKey: ['invoice', savedId] });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
      }
      const shareUrl = `${window.location.origin}/p/${token}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 1800);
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
      setSharing(false);
    }
  };

  const rotateShareLink = async () => {
    if (!savedId || currentStatus === 'draft') return;
    setRotatingShare(true);
    try {
      const result = await apiFetch<{ publicToken: string }>(
        `/api/invoices/${savedId}/share/rotate`,
        { method: 'POST' },
      );
      setPublicToken(result.publicToken);
      queryClient.invalidateQueries({ queryKey: ['invoice', savedId] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      const shareUrl = `${window.location.origin}/p/${result.publicToken}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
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
      setRotatingShare(false);
    }
  };

  const revokeShareLink = async () => {
    if (!savedId) return;
    setRevokingShare(true);
    try {
      await apiFetch(`/api/invoices/${savedId}/share`, { method: 'DELETE' });
      setPublicToken(undefined);
      setCopiedShare(false);
      queryClient.invalidateQueries({ queryKey: ['invoice', savedId] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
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
      setRevokingShare(false);
    }
  };

  const applyAiDraft = (draft: AiParsedDraft) => {
    setAiClientNotice(null);
    if (draft.clientName) {
      const target = draft.clientName.trim().toLowerCase();
      const match =
        clients.find((c) => c.name.toLowerCase() === target) ??
        clients.find(
          (c) => c.name.toLowerCase().includes(target) || target.includes(c.name.toLowerCase()),
        );
      if (match) {
        form.setValue('clientId', match.id, { shouldValidate: true, shouldDirty: true });
      } else {
        setAiClientNotice(
          `Client "${draft.clientName}" wasn't found in your directory — select or add one below.`,
        );
      }
    }
    if (draft.project !== undefined) {
      form.setValue('project', draft.project, { shouldDirty: true });
    }
    if (draft.issueDate) {
      form.setValue('issueDate', draft.issueDate, { shouldValidate: true, shouldDirty: true });
    }
    if (draft.dueDate) {
      form.setValue('dueDate', draft.dueDate, { shouldValidate: true, shouldDirty: true });
    } else if (typeof draft.dueDays === 'number' && Number.isFinite(draft.dueDays)) {
      form.setValue('dueDate', addDaysIso(Math.max(0, Math.round(draft.dueDays))), {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
    if (draft.gstMode === 'intra' || draft.gstMode === 'inter' || draft.gstMode === 'none') {
      form.setValue('gstMode', draft.gstMode, { shouldDirty: true });
    }
    if (draft.notes !== undefined) {
      form.setValue('notes', draft.notes, { shouldDirty: true });
    }
    if (Array.isArray(draft.items) && draft.items.length > 0) {
      const mapped = draft.items.map((item) => {
        const rawQty = item.quantity ?? item.qty ?? 1;
        const quantity = Number.isFinite(Number(rawQty)) && Number(rawQty) > 0 ? Number(rawQty) : 1;
        const paise = item.ratePaise ?? item.unitPricePaise;
        const rate =
          typeof paise === 'number' && Number.isFinite(paise)
            ? Math.max(0, paise / 100)
            : typeof item.rate === 'number' && Number.isFinite(item.rate)
              ? Math.max(0, item.rate)
              : 0;
        const rawGst =
          item.gstRate ??
          (typeof item.gstRateBps === 'number' ? Math.round(item.gstRateBps / 100) : 18);
        const gstRate = [0, 5, 12, 18, 28].includes(Number(rawGst)) ? Number(rawGst) : 18;
        return {
          description: item.description ?? '',
          hsnSac: item.hsnSac ?? item.hsn ?? '',
          quantity,
          rate,
          gstRate,
        };
      });
      replace(mapped);
    }
  };

  if (isEdit && invoiceQuery.isPending) return <EditorSkeleton />;

  if (isEdit && invoiceQuery.isError) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-lg border border-line bg-paper px-6 py-10 text-center shadow-[var(--shadow-card)]">
        <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-muted">
          <FileText className="h-5 w-5" />
        </span>
        <h2 className="mt-3 text-sm font-semibold text-ink">Invoice could not load</h2>
        <p className="mt-1 text-xs leading-5 text-muted">{errorMessage(invoiceQuery.error)}</p>
        <Link
          href="/invoices"
          className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-paper px-3 text-xs font-medium text-ink transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface active:scale-[0.97]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to invoices
        </Link>
      </div>
    );
  }

  const previewItems = toPreviewItems(values);
  const totals = calculatePreviewTotals(previewItems, values.gstMode);
  const selectedClient =
    clients.find((client) => client.id === values.clientId) ??
    (invoice && invoice.client.id === values.clientId ? invoice.client : null);
  const overdue =
    currentStatus === 'open' && values.dueDate ? values.dueDate < todayIso() : false;
  const primaryStatus: InvoiceStatus = currentStatus === 'paid' ? 'paid' : 'open';
  const primaryLabel =
    currentStatus === 'paid'
      ? 'Save changes'
      : isEdit && currentStatus === 'open'
        ? 'Save changes'
        : 'Save & open';
  const showDraftButton = currentStatus !== 'paid';
  const gstMode = (values.gstMode ?? 'intra') as GstMode;
  const itemErrors = form.formState.errors.items;

  return (
    <div className="ledger-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/invoices"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All invoices
        </Link>
        <div className="flex items-center gap-0.5 rounded-md border border-line bg-surface p-0.5 xl:hidden">
          <button
            type="button"
            onClick={() => setMobileView('form')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[11px] font-medium transition-[background-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97]',
              mobileView === 'form'
                ? 'bg-paper text-ink shadow-[var(--shadow-card)]'
                : 'text-muted hover:text-ink',
            )}
          >
            <PencilLine className="h-3 w-3" />
            Form
          </button>
          <button
            type="button"
            onClick={() => setMobileView('preview')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[11px] font-medium transition-[background-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97]',
              mobileView === 'preview'
                ? 'bg-paper text-ink shadow-[var(--shadow-card)]'
                : 'text-muted hover:text-ink',
            )}
          >
            <Eye className="h-3 w-3" />
            Preview
          </button>
        </div>
      </div>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
            {isEdit ? 'Edit invoice' : 'New invoice'}
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <h2 className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular text-ink">
              {form.watch('number') || 'Untitled invoice'}
            </h2>
            <StatusBadge invoice={{ status: currentStatus, pastDue: overdue }} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {isEdit
              ? 'Update the details and save. Totals are recalculated on the server.'
              : 'Fill in the details, preview as you go, and save as a draft or open for payment.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {savedId && (
            <>
              <Button
                onClick={copyShareLink}
                loading={sharing}
                disabled={currentStatus === 'draft' || rotatingShare || revokingShare}
                title={currentStatus === 'draft' ? 'Open invoice before sharing' : undefined}
                icon={
                  !sharing ? (
                    copiedShare ? (
                      <Check className="h-3.5 w-3.5 text-paid" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" />
                    )
                  ) : undefined
                }
              >
                {copiedShare ? 'Link copied' : 'Share link'}
              </Button>
              {publicToken && currentStatus !== 'draft' && (
                <>
                  <Button
                    onClick={rotateShareLink}
                    loading={rotatingShare}
                    disabled={sharing || revokingShare}
                    title="Generate a new share link and invalidate the old one"
                    icon={!rotatingShare ? <RotateCw className="h-3.5 w-3.5" /> : undefined}
                  >
                    Rotate link
                  </Button>
                  <Button
                    onClick={revokeShareLink}
                    loading={revokingShare}
                    disabled={sharing || rotatingShare}
                    title="Disable the public share link"
                    icon={!revokingShare ? <Link2Off className="h-3.5 w-3.5" /> : undefined}
                  >
                    Revoke
                  </Button>
                </>
              )}
              <Button
                onClick={downloadPdf}
                loading={downloading}
                icon={!downloading ? <Download className="h-3.5 w-3.5" /> : undefined}
              >
                Download PDF
              </Button>
            </>
          )}
        </div>
      </header>

      {!isEdit && (
        <div className="space-y-2">
          <AiDraftBar
            currentDraft={{
              clientName: selectedClient?.name ?? '',
              project: values.project ?? '',
              issueDate: values.issueDate,
              dueDate: values.dueDate,
              gstMode,
              notes: values.notes ?? '',
              items: values.items
                .filter(
                  (item) =>
                    item.description.trim() !== '' ||
                    Number(item.rate) > 0 ||
                    item.hsnSac.trim() !== '',
                )
                .map((item) => ({
                  description: item.description,
                  hsnSac: item.hsnSac,
                  hsn: item.hsnSac,
                  quantity: Number(item.quantity) || 1,
                  qty: Number(item.quantity) || 1,
                  ratePaise: Math.round((Number(item.rate) || 0) * 100),
                  unitPricePaise: Math.round((Number(item.rate) || 0) * 100),
                  gstRate: Number(item.gstRate) || 0,
                  gstRateBps: Math.round((Number(item.gstRate) || 0) * 100),
                })),
            }}
            onApplyDraft={applyAiDraft}
          />
          {aiClientNotice && (
            <p className="px-1 text-xs text-muted">{aiClientNotice}</p>
          )}
        </div>
      )}

      {banner && <FormBanner message={banner} />}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_440px] 2xl:grid-cols-[minmax(0,1fr)_480px]">
        <div className={cn(mobileView === 'preview' && 'hidden xl:block')}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit(primaryStatus);
            }}
            noValidate
            className="overflow-visible rounded-lg border border-line bg-paper shadow-[var(--shadow-card)]"
          >
            <AccordionSection
              step="01"
              title="Client & details"
              description="Who the invoice is for, and when it is due."
            >
              <div className="grid gap-3.5">
                <Field
                  label="Client"
                  required
                  error={form.formState.errors.clientId?.message}
                  hint={
                    clients.length === 0 && !clientsQuery.isPending
                      ? 'No clients yet — add one right from this field.'
                      : undefined
                  }
                >
                  <ClientCombobox
                    clients={clients}
                    value={values.clientId}
                    onChange={(clientId) =>
                      form.setValue('clientId', clientId, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    onAddNew={() => setClientModalOpen(true)}
                    loading={clientsQuery.isPending}
                    invalid={Boolean(form.formState.errors.clientId)}
                  />
                </Field>

                <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
                  <Field
                    label="Project or description"
                    error={form.formState.errors.project?.message}
                  >
                    <Input
                      placeholder="Product design retainer — November"
                      {...form.register('project')}
                    />
                  </Field>
                  <Field
                    label="Invoice number"
                    error={form.formState.errors.number?.message}
                    hint={!isEdit ? 'Auto-generated, editable.' : undefined}
                  >
                    <Input
                      placeholder="INV-1001"
                      className="tabular"
                      {...form.register('number')}
                    />
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Issue date"
                    required
                    error={form.formState.errors.issueDate?.message}
                  >
                    <Input type="date" className="tabular" {...form.register('issueDate')} />
                  </Field>
                  <Field label="Due date" required error={form.formState.errors.dueDate?.message}>
                    <Input type="date" className="tabular" {...form.register('dueDate')} />
                  </Field>
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              step="02"
              title="Line items"
              description="Describe the work, quantity, rate, and GST for each line."
            >
              <div className="hidden gap-2 border-b border-line pb-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-subtle xl:grid xl:grid-cols-[minmax(0,1fr)_72px_58px_88px_64px_86px_28px]">
                <span>Description</span>
                <span>HSN/SAC</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Rate (₹)</span>
                <span className="text-right">GST</span>
                <span className="text-right">Amount</span>
                <span />
              </div>

              <div className="mt-1 divide-y divide-line/70 xl:divide-y-0">
                {fields.map((field, index) => {
                  const item = values.items[index];
                  const quantity = Number.isFinite(Number(item?.quantity))
                    ? Number(item?.quantity)
                    : 0;
                  const rate = Number.isFinite(Number(item?.rate)) ? Number(item?.rate) : 0;
                  const ratePaise = Math.max(0, Math.round(rate * 100));
                  const amountPaise = Math.max(0, Math.round(ratePaise * quantity));
                  const errors = itemErrors?.[index];
                  return (
                    <div
                      key={field.id}
                      className="relative grid grid-cols-2 gap-x-2.5 gap-y-2.5 py-3 xl:grid-cols-[minmax(0,1fr)_72px_58px_88px_64px_86px_28px] xl:items-start xl:gap-2 xl:py-2"
                    >
                      <div className="col-span-2 grid gap-1 xl:col-span-1">
                        <label className="text-[10px] font-medium text-muted xl:hidden">
                          Description
                        </label>
                        <Input
                          placeholder="Design services"
                          aria-label={`Description for item ${index + 1}`}
                          aria-invalid={errors?.description ? true : undefined}
                          {...form.register(`items.${index}.description`)}
                        />
                        {errors?.description && (
                          <p className="text-[10px] text-danger">{errors.description.message}</p>
                        )}
                      </div>

                      <div className="grid gap-1">
                        <label className="text-[10px] font-medium text-muted xl:hidden">
                          HSN/SAC
                        </label>
                        <Input
                          placeholder="998314"
                          aria-label={`HSN or SAC for item ${index + 1}`}
                          className="px-2 text-center tabular"
                          {...form.register(`items.${index}.hsnSac`)}
                        />
                      </div>

                      <div className="grid gap-1">
                        <label className="text-[10px] font-medium text-muted xl:hidden">Qty</label>
                        <Input
                          type="number"
                          inputMode="decimal"
                          step="0.001"
                          min="0"
                          aria-label={`Quantity for item ${index + 1}`}
                          aria-invalid={errors?.quantity ? true : undefined}
                          className="px-2 text-right tabular"
                          {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                        />
                      </div>

                      <div className="grid gap-1">
                        <label className="text-[10px] font-medium text-muted xl:hidden">
                          Rate (₹)
                        </label>
                        <Input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          aria-label={`Rate in rupees for item ${index + 1}`}
                          aria-invalid={errors?.rate ? true : undefined}
                          className="px-2 text-right tabular"
                          {...form.register(`items.${index}.rate`, { valueAsNumber: true })}
                        />
                      </div>

                      <div className="grid gap-1">
                        <label className="text-[10px] font-medium text-muted xl:hidden">GST</label>
                        <Select
                          aria-label={`GST rate for item ${index + 1}`}
                          className="h-9 pl-2 pr-6 text-right text-xs tabular"
                          {...form.register(`items.${index}.gstRate`, { valueAsNumber: true })}
                        >
                          {[0, 5, 12, 18, 28].map((rateOption) => (
                            <option key={rateOption} value={rateOption}>
                              {rateOption}%
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="grid gap-1">
                        <label className="text-[10px] font-medium text-muted xl:hidden">
                          Amount
                        </label>
                        <div className="flex h-9 items-center justify-end rounded-md bg-surface px-2.5 text-xs font-semibold tabular text-ink">
                          {formatMoney(amountPaise)}
                        </div>
                      </div>

                      <div className="absolute right-0 top-2.5 xl:static xl:flex xl:justify-end xl:pt-1">
                        <button
                          type="button"
                          onClick={() => remove(index)}
                          disabled={fields.length === 1}
                          aria-label={`Remove item ${index + 1}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-[background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-overdue-soft hover:text-danger active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(itemErrors?.message || itemErrors?.root?.message) && (
                <p className="text-[11px] text-danger">
                  {itemErrors.message ?? itemErrors.root?.message}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <Button
                  size="sm"
                  onClick={() =>
                    append({
                      ...DEFAULT_ITEM,
                      gstRate: user?.defaults?.defaultGstRate ?? DEFAULT_ITEM.gstRate,
                    })
                  }
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add line item
                </Button>
                <dl className="flex items-center gap-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <dt className="text-muted">Subtotal</dt>
                    <dd className="font-medium tabular text-ink">
                      {formatMoney(totals.subtotalPaise)}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt className="text-muted">Tax</dt>
                    <dd className="font-medium tabular text-ink">{formatMoney(totals.taxPaise)}</dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt className="font-medium text-ink">Total</dt>
                    <dd className="font-semibold tabular text-primary">
                      {formatMoney(totals.totalPaise)}
                    </dd>
                  </div>
                </dl>
              </div>
            </AccordionSection>

            <AccordionSection
              step="03"
              title="Tax, notes & signature"
              description="Choose how GST applies, then add payment context."
            >
              <div className="grid gap-4">
                <fieldset>
                  <legend className="text-xs font-medium text-ink">GST treatment</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {[
                      { value: 'intra', title: 'Intra-state', detail: 'CGST + SGST' },
                      { value: 'inter', title: 'Inter-state', detail: 'IGST' },
                      { value: 'none', title: 'No GST', detail: 'Exempt or unregistered' },
                    ].map((option) => (
                      <label
                        key={option.value}
                        className={cn(
                          'flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2.5 transition-[border-color,background-color] duration-150 ease-[var(--ease-out)]',
                          gstMode === option.value
                            ? 'border-primary/40 bg-primary-soft'
                            : 'border-line bg-paper hover:bg-surface',
                        )}
                      >
                        <input
                          type="radio"
                          value={option.value}
                          className="mt-0.5 h-3.5 w-3.5 accent-primary"
                          {...form.register('gstMode')}
                        />
                        <span>
                          <span className="block text-xs font-semibold text-ink">
                            {option.title}
                          </span>
                          <span className="block text-[11px] text-muted">{option.detail}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="grid gap-3.5 sm:grid-cols-[1fr_220px]">
                  <Field
                    label="Notes"
                    hint={`${(values.notes ?? '').length}/2000 · shown on the invoice and PDF.`}
                    error={form.formState.errors.notes?.message}
                  >
                    <Textarea
                      rows={3}
                      placeholder="Thank you for your business. Payment due within 15 days."
                      {...form.register('notes')}
                    />
                  </Field>
                  <Field
                    label="Signature name"
                    hint="Leave blank to use your business signature."
                    error={form.formState.errors.signature?.message}
                  >
                    <Input placeholder="Aarav Mehta" {...form.register('signature')} />
                  </Field>
                </div>
              </div>
            </AccordionSection>

            <div className="flex flex-col gap-2.5 border-t border-line bg-surface/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-4 text-muted">
                Totals are stored in paise and recalculated by the API on every save.
              </p>
              <div className="flex items-center gap-2">
                {showDraftButton && (
                  <Button
                    onClick={() => submit('draft')}
                    loading={save.isPending && save.variables?.status === 'draft'}
                    disabled={save.isPending}
                  >
                    {isEdit ? 'Save as draft' : 'Save draft'}
                  </Button>
                )}
                <Button
                  variant="primary"
                  onClick={() => submit(primaryStatus)}
                  loading={save.isPending && save.variables?.status === primaryStatus}
                  disabled={save.isPending}
                >
                  {primaryLabel}
                </Button>
              </div>
            </div>
          </form>
        </div>

        <aside
          className={cn(
            'space-y-2.5 xl:sticky xl:top-6',
            mobileView === 'form' && 'hidden xl:block',
          )}
        >
          <div className="flex items-center justify-between px-0.5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Live preview
              </p>
              <p className="text-[11px] text-subtle">Updates as you type. Reflects the saved PDF.</p>
            </div>
            <ReceiptText className="h-4 w-4 text-subtle" />
          </div>
          <InvoicePreview
            business={user?.business ?? EMPTY_BUSINESS}
            bank={user?.bank ?? EMPTY_BANK}
            invoice={{
              number: values.number ?? '',
              project: values.project ?? '',
              issueDate: values.issueDate ?? '',
              dueDate: values.dueDate ?? '',
              status: currentStatus,
              pastDue: overdue,
              gstMode,
              notes: values.notes ?? '',
              signature: values.signature ?? '',
            }}
            client={
              selectedClient
                ? {
                    name: selectedClient.name,
                    email: selectedClient.email,
                    phone: selectedClient.phone,
                    address: selectedClient.address,
                    gstin: selectedClient.gstin,
                  }
                : null
            }
            items={previewItems}
          />
          {!isEdit && (
            <p className="flex items-center gap-1.5 px-1 text-[11px] text-subtle">
              <LoaderCircle className={cn('h-3 w-3', nextNumberQuery.isFetching && 'animate-spin')} />
              Next number is reserved when you save.
            </p>
          )}
        </aside>
      </div>

      <ClientFormModal
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        onSaved={(client) => {
          form.setValue('clientId', client.id, { shouldValidate: true, shouldDirty: true });
        }}
      />
    </div>
  );
}
