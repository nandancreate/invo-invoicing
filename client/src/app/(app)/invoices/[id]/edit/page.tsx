import type { Metadata } from 'next';
import { InvoiceEditor } from '@/components/invoices/invoice-editor';

export const metadata: Metadata = { title: 'Edit invoice' };

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoiceEditor invoiceId={id} />;
}
