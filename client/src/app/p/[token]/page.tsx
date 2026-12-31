'use client';

import { useParams } from 'next/navigation';
import { Download, FileText, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand-mark';
import { InvoicePreview } from '@/components/invoices/invoice-preview';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Bank, Business, Invoice } from '@/types';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');

interface PublicBusinessPayload {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  website?: string;
  gstin?: string;
  signature?: string;
  upiId?: string;
  bank?: Partial<Bank>;
}

interface PublicInvoiceResponse {
  invoice: Invoice;
  business?: PublicBusinessPayload;
  bank?: Partial<Bank>;
}

function buildPublicUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export default function PublicInvoicePage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';
  const [data, setData] = useState<PublicInvoiceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invalid invoice link.');
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDownloadError(null);

    fetch(buildPublicUrl(`/api/public/invoices/${encodeURIComponent(token)}`), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { message?: string } | null;
          throw new Error(body?.message || 'This invoice link is invalid or no longer available.');
        }
        return (await response.json()) as PublicInvoiceResponse;
      })
      .then((payload) => {
        setData(payload);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load this invoice.');
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [token]);

  const handleDownloadPdf = async () => {
    if (!token || !data?.invoice) return;
    setDownloadError(null);
    setDownloading(true);
    try {
      const response = await fetch(
        buildPublicUrl(`/api/public/invoices/${encodeURIComponent(token)}/pdf`),
        { method: 'GET', cache: 'no-store' },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message || 'Could not download PDF.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${data.invoice.number || 'invoice'}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not download PDF.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface/50 px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-8 w-28" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-8 w-28" />
            </div>
          </div>
          <Skeleton className="h-[680px] w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (error || !data?.invoice) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface/50 px-4 py-12">
        <div className="w-full max-w-md rounded-lg border border-line bg-paper px-6 py-10 text-center shadow-[var(--shadow-card)]">
          <div className="flex justify-center">
            <BrandMark size={32} />
          </div>
          <span className="mx-auto mt-5 flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-muted">
            <FileText className="h-5 w-5" />
          </span>
          <h1 className="mt-3 text-base font-semibold text-ink">Invoice not found</h1>
          <p className="mt-1.5 text-xs leading-5 text-muted">
            {error || 'This share link may be incorrect or the invoice was removed.'}
          </p>
        </div>
      </div>
    );
  }

  const { invoice } = data;
  const rawBusiness = data.business ?? {};
  const rawBank = data.bank ?? rawBusiness.bank ?? {};

  const business: Business = {
    name: rawBusiness.name ?? '',
    email: rawBusiness.email ?? '',
    phone: rawBusiness.phone ?? '',
    address: rawBusiness.address ?? '',
    website: rawBusiness.website ?? '',
    gstin: rawBusiness.gstin ?? '',
    signature: rawBusiness.signature ?? '',
  };

  const bank: Bank = {
    accountName: rawBank.accountName ?? '',
    bankName: rawBank.bankName ?? '',
    accountNumber: rawBank.accountNumber ?? '',
    ifsc: rawBank.ifsc ?? '',
    upiId: rawBank.upiId ?? rawBusiness.upiId ?? '',
  };

  return (
    <div className="min-h-screen bg-surface/50 print:bg-white">
      <header className="border-b border-line bg-paper/95 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark size={28} showWordmark subtitle="Shared invoice" />
            <span className="h-4 w-px bg-line" aria-hidden />
            <div className="flex items-center gap-2">
              <span className="mono-num text-sm font-semibold text-ink">{invoice.number}</span>
              <StatusBadge invoice={invoice} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => window.print()}
              icon={<Printer className="h-3.5 w-3.5" />}
            >
              Print
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={handleDownloadPdf}
              loading={downloading}
              icon={!downloading ? <Download className="h-3.5 w-3.5" /> : undefined}
            >
              Download PDF
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
        {downloadError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-overdue-border bg-overdue-soft px-3.5 py-2.5 text-[12px] leading-4 text-overdue print:hidden"
          >
            {downloadError}
          </div>
        )}
        <InvoicePreview
          business={business}
          bank={bank}
          invoice={{
            number: invoice.number,
            project: invoice.project,
            issueDate: invoice.issueDate,
            dueDate: invoice.dueDate,
            status: invoice.status,
            pastDue: invoice.pastDue,
            gstMode: invoice.gstMode,
            notes: invoice.notes,
            signature: invoice.signature,
          }}
          client={
            invoice.client
              ? {
                  name: invoice.client.name,
                  email: invoice.client.email,
                  phone: invoice.client.phone,
                  address: invoice.client.address,
                  gstin: invoice.client.gstin,
                }
              : null
          }
          items={invoice.items}
          className="print:border-0 print:bg-transparent print:p-0"
        />
      </main>
    </div>
  );
}
