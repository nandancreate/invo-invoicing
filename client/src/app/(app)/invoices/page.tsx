import type { Metadata } from 'next';
import { InvoiceList } from '@/components/invoices/invoice-list';

export const metadata: Metadata = { title: 'Invoices' };

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const search = typeof params.q === 'string' ? params.q : '';
  return <InvoiceList key={search} initialSearch={search} />;
}
