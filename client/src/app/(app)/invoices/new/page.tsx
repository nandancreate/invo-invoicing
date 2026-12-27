import type { Metadata } from 'next';
import { InvoiceEditor } from '@/components/invoices/invoice-editor';

export const metadata: Metadata = { title: 'New invoice' };

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  const { clientId } = await searchParams;
  return <InvoiceEditor initialClientId={clientId} />;
}
