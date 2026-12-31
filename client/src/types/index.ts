export type GstMode = 'intra' | 'inter' | 'none';
export type InvoiceStatus = 'draft' | 'open' | 'paid';
export type DisplayStatus = InvoiceStatus | 'past_due';

export interface Business {
  name: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  gstin: string;
  signature: string;
}

export interface Bank {
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
}

export type PaymentTerms = 'Net 7' | 'Net 14' | 'Net 30';

export interface InvoiceDefaults {
  invoicePrefix: string;
  paymentTerms: PaymentTerms;
  defaultGstRate: 0 | 5 | 12 | 18;
}

export interface User {
  id: string;
  name: string;
  email: string;
  business: Business;
  bank: Bank;
  defaults?: InvoiceDefaults;
  createdAt: string;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  gstin: string;
  state: string;
  createdAt: string;
  updatedAt: string;
  invoiceCount?: number;
  billedPaise?: number;
}

export interface InvoiceItem {
  description: string;
  hsnSac: string;
  quantity: number;
  ratePaise: number;
  gstRate: number;
}

export interface Invoice {
  id: string;
  number: string;
  project: string;
  issueDate: string;
  dueDate: string;
  items: InvoiceItem[];
  gstMode: GstMode;
  notes: string;
  signature: string;
  status: InvoiceStatus;
  pastDue: boolean;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidAt: string | null;
  publicToken?: string;
  createdAt: string;
  updatedAt: string;
  client: {
    id: string;
    name: string;
    email: string;
    phone: string;
    address: string;
    website: string;
    gstin: string;
    state: string;
  };
}

export interface InvoiceCounts {
  all: number;
  draft: number;
  open: number;
  paid: number;
  pastDue: number;
}

export interface InvoiceListTotals {
  billedPaise: number;
  collectedPaise: number;
  openPaise: number;
  pastDuePaise: number;
}

export interface InvoiceSummaryResponse {
  collectedPaise: number;
  openPaise: number;
  pastDuePaise: number;
}

export interface InvoiceListResponse {
  invoices: Invoice[];
  counts: InvoiceCounts;
  totals: InvoiceListTotals;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiErrorBody {
  message?: string;
  code?: string;
  details?: Array<{ path: string; message: string }>;
}
