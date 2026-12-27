import { randomBytes } from 'node:crypto';
import { Schema, Types, model, type HydratedDocument } from 'mongoose';

export const GST_MODES = ['intra', 'inter', 'none'] as const;
export type GstMode = (typeof GST_MODES)[number];

export const INVOICE_STATUSES = ['draft', 'open', 'paid'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface InvoiceItem {
  description: string;
  hsnSac: string;
  quantity: number;
  ratePaise: number;
  gstRate: number;
}

export interface Invoice {
  owner: Types.ObjectId;
  client: Types.ObjectId;
  number: string;
  project: string;
  issueDate: Date;
  dueDate: Date;
  items: InvoiceItem[];
  gstMode: GstMode;
  notes: string;
  signature: string;
  status: InvoiceStatus;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidAt?: Date;
  publicToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type InvoiceDocument = HydratedDocument<Invoice>;

const itemSchema = new Schema<InvoiceItem>(
  {
    description: { type: String, required: true, trim: true, maxlength: 240 },
    hsnSac: { type: String, trim: true, maxlength: 20, default: '' },
    quantity: { type: Number, required: true, min: 0.001, max: 100_000 },
    ratePaise: { type: Number, required: true, min: 0, max: 1_000_000_000_000 },
    gstRate: { type: Number, required: true, min: 0, max: 100, default: 18 },
  },
  { _id: false },
);

const invoiceSchema = new Schema<Invoice>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    client: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    number: { type: String, required: true, trim: true, uppercase: true, maxlength: 48 },
    project: { type: String, trim: true, maxlength: 160, default: '' },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    items: {
      type: [itemSchema],
      required: true,
      validate: {
        validator: (items: InvoiceItem[]) => items.length > 0 && items.length <= 50,
        message: 'An invoice needs between 1 and 50 line items',
      },
    },
    gstMode: { type: String, enum: GST_MODES, required: true, default: 'intra' },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    signature: { type: String, trim: true, maxlength: 120, default: '' },
    status: { type: String, enum: INVOICE_STATUSES, required: true, default: 'draft', index: true },
    subtotalPaise: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, required: true, min: 0 },
    sgstPaise: { type: Number, required: true, min: 0 },
    igstPaise: { type: Number, required: true, min: 0 },
    taxPaise: { type: Number, required: true, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    paidAt: { type: Date },
    publicToken: {
      type: String,
      trim: true,
      default: () => randomBytes(16).toString('base64url'),
    },
  },
  { timestamps: true },
);

invoiceSchema.index({ owner: 1, number: 1 }, { unique: true });
invoiceSchema.index({ owner: 1, status: 1, dueDate: 1 });
invoiceSchema.index({ owner: 1, issueDate: -1 });
invoiceSchema.index({ owner: 1, client: 1 });
invoiceSchema.index({ publicToken: 1 }, { unique: true, sparse: true });

export const InvoiceModel = model<Invoice>('Invoice', invoiceSchema);
