import { BrandMark } from '@/components/brand-mark';
import { StatusBadge } from '@/components/ui/badge';
import { calculatePreviewTotals } from '@/lib/calc';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, quantityLabel } from '@/lib/format';
import type { Bank, Business, GstMode, InvoiceItem, InvoiceStatus } from '@/types';

export interface InvoicePreviewProps {
  business: Business;
  bank: Bank;
  invoice: {
    number: string;
    project: string;
    issueDate: string;
    dueDate: string;
    status: InvoiceStatus;
    pastDue?: boolean;
    gstMode: GstMode;
    notes: string;
    signature: string;
  };
  client: {
    name: string;
    email: string;
    phone: string;
    address: string;
    gstin: string;
  } | null;
  items: InvoiceItem[];
  className?: string;
}

export function InvoicePreview({
  business,
  bank,
  invoice,
  client,
  items,
  className,
}: InvoicePreviewProps) {
  const totals = calculatePreviewTotals(items, invoice.gstMode);
  const hasBank = Boolean(
    bank.accountName || bank.bankName || bank.accountNumber || bank.ifsc || bank.upiId,
  );
  const businessLines = [business.address, business.email, business.phone, business.website].filter(
    Boolean,
  );

  return (
    <div className={cn('drafting-mat relative rounded-lg p-3 sm:p-4', className)}>
      <span className="crop-mark crop-tl" aria-hidden />
      <span className="crop-mark crop-tr" aria-hidden />
      <span className="crop-mark crop-bl" aria-hidden />
      <span className="crop-mark crop-br" aria-hidden />
      <article
        className="a4-paper invoice-sheet overflow-hidden rounded border border-line border-t-2 border-t-primary bg-paper shadow-[var(--shadow-card)]"
        aria-label="Invoice preview"
      >
        <div className="p-6 sm:p-7">
          <header className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[-0.01em] text-ink">
                {business.name || 'Your studio'}
              </p>
              <div className="mt-1.5 space-y-0.5 text-[10px] leading-[1.55] text-muted">
                {businessLines.length > 0 ? (
                  businessLines.map((line, index) => (
                    <p key={`${index}-${line}`} className="whitespace-pre-line">
                      {line}
                    </p>
                  ))
                ) : (
                  <p>Add your business details in Settings</p>
                )}
                {business.gstin && <p className="mono-num">GSTIN {business.gstin}</p>}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="flex items-center justify-end gap-1.5">
                <BrandMark size={16} forceLight className="h-4 w-4 shrink-0" />
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">
                  Invoice
                </p>
              </div>
              <p className="mono-num mt-1 text-sm font-semibold text-ink">
                {invoice.number || 'INV-XXXX'}
              </p>
              <div className="mt-2 flex justify-end">
                <StatusBadge
                  invoice={{ status: invoice.status, pastDue: invoice.pastDue ?? false }}
                />
              </div>
            </div>
          </header>

          <div className="mt-6 grid gap-4 rounded-md border border-line bg-surface/70 px-4 py-3.5 sm:grid-cols-[1.15fr_1fr]">
            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-subtle">
                Bill to
              </p>
              <p className="mt-1 truncate text-xs font-semibold text-ink">
                {client?.name || 'Select a client'}
              </p>
              <div className="mt-1 space-y-0.5 text-[10px] leading-[1.5] text-muted">
                {client?.address && <p className="whitespace-pre-line">{client.address}</p>}
                {client?.email && <p>{client.email}</p>}
                {client?.phone && <p className="mono-num">{client.phone}</p>}
                {client?.gstin && <p className="mono-num">GSTIN {client.gstin}</p>}
                {!client && <p>Client details appear here.</p>}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px] sm:justify-self-end sm:text-right">
              <div>
                <dt className="text-subtle">Issued</dt>
                <dd className="mono-num mt-0.5 font-medium text-ink">
                  {formatDate(invoice.issueDate)}
                </dd>
              </div>
              <div>
                <dt className="text-subtle">Due</dt>
                <dd className="mono-num mt-0.5 font-medium text-ink">
                  {formatDate(invoice.dueDate)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-subtle">Project</dt>
                <dd className="mt-0.5 truncate font-medium text-ink">{invoice.project || '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6">
            <div className="grid grid-cols-[1fr_44px_34px_62px_34px_70px] items-center gap-1 border-b border-line pb-2 text-[9px] font-semibold uppercase tracking-[0.08em] text-subtle sm:grid-cols-[1fr_52px_38px_74px_40px_84px]">
              <span>Description</span>
              <span className="text-right">HSN</span>
              <span className="text-right">Qty</span>
              <span className="text-right">Rate</span>
              <span className="text-right">GST</span>
              <span className="text-right">Amount</span>
            </div>
            {items.length === 0 ? (
              <p className="py-8 text-center text-[11px] text-subtle">
                Add a line item to see the totals.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {items.map((item, index) => {
                  const amount = Math.round((item.ratePaise || 0) * (item.quantity || 0));
                  return (
                    <div
                      key={index}
                      className="grid grid-cols-[1fr_44px_34px_62px_34px_70px] items-baseline gap-1 py-2.5 text-[10px] sm:grid-cols-[1fr_52px_38px_74px_40px_84px]"
                    >
                      <span className="min-w-0 pr-2">
                        <span className="block truncate font-medium text-ink">
                          {item.description || 'Untitled item'}
                        </span>
                      </span>
                      <span className="mono-num truncate text-right text-muted">
                        {item.hsnSac || '—'}
                      </span>
                      <span className="mono-num text-right text-muted">
                        {quantityLabel(item.quantity || 0)}
                      </span>
                      <span className="mono-num text-right text-muted">
                        {formatMoney(item.ratePaise || 0)}
                      </span>
                      <span className="mono-num text-right text-muted">{item.gstRate}%</span>
                      <span className="mono-num text-right font-medium text-ink">
                        {formatMoney(amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end border-t border-line pt-4">
            <dl className="w-full max-w-[230px] space-y-1.5 text-[11px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="mono-num text-ink">{formatMoney(totals.subtotalPaise)}</dd>
              </div>
              {invoice.gstMode === 'intra' && (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">CGST</dt>
                    <dd className="mono-num text-ink">{formatMoney(totals.cgstPaise)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">SGST</dt>
                    <dd className="mono-num text-ink">{formatMoney(totals.sgstPaise)}</dd>
                  </div>
                </>
              )}
              {invoice.gstMode === 'inter' && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">IGST</dt>
                  <dd className="mono-num text-ink">{formatMoney(totals.igstPaise)}</dd>
                </div>
              )}
              {invoice.gstMode === 'none' && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">GST</dt>
                  <dd className="text-ink">Not applied</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2.5">
                <dt className="text-xs font-semibold text-ink">Total due</dt>
                <dd className="mono-num text-sm font-semibold text-primary">
                  {formatMoney(totals.totalPaise)}
                </dd>
              </div>
            </dl>
          </div>

          {(invoice.notes || bank.accountName || business.signature) && (
            <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
              <div className="space-y-3">
                {invoice.notes && (
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-subtle">
                      Notes
                    </p>
                    <p className="mt-1 whitespace-pre-line text-[10px] leading-[1.55] text-muted">
                      {invoice.notes}
                    </p>
                  </div>
                )}
                {hasBank && (
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-subtle">
                      Payment details
                    </p>
                    <div className="mt-1 space-y-0.5 text-[10px] leading-[1.5] text-muted">
                      {bank.accountName && <p>Account: {bank.accountName}</p>}
                      {bank.bankName && <p>{bank.bankName}</p>}
                      {bank.accountNumber && (
                        <p className="mono-num">A/C {bank.accountNumber}</p>
                      )}
                      {bank.ifsc && <p className="mono-num">IFSC {bank.ifsc}</p>}
                      {bank.upiId && <p>UPI {bank.upiId}</p>}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-col items-start justify-end sm:items-end">
                {(invoice.signature || business.signature) && (
                  <>
                    <p className="text-xs font-medium italic text-ink">
                      {invoice.signature || business.signature}
                    </p>
                    <span className="mt-1.5 block h-px w-36 bg-line-strong" />
                    <p className="mt-1 text-[9px] uppercase tracking-[0.1em] text-subtle">
                      Authorised signature
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          <footer className="mt-6 flex items-center justify-between border-t border-line pt-3 text-[9px] text-subtle">
            <span>Generated with Invo</span>
            <span className="mono-num">{invoice.number || 'INV-XXXX'}</span>
          </footer>
        </div>
      </article>
    </div>
  );
}
