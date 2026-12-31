import mongoose, { Types } from 'mongoose';
import { ApiError } from '../lib/api-error.js';
import { calculateInvoiceTotals, type GstMode } from '../lib/money.js';
import { ClientModel, type ClientDocument } from '../models/client.js';
import {
  InvoiceModel,
  type InvoiceDocument,
  type InvoiceItem,
  type InvoiceStatus,
} from '../models/invoice.js';
import { UserModel } from '../models/user.js';
import { parseDateOnly } from '../schemas/invoice.js';

export function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function isPastDue(status: InvoiceStatus, dueDate: Date): boolean {
  return status === 'open' && dueDate.getTime() < startOfTodayUtc().getTime();
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function toInvoiceResponse(invoice: InvoiceDocument) {
  const client = invoice.client as unknown as ClientDocument | null | undefined;
  if (!client) throw new ApiError(500, 'Invoice client missing');
  const pastDue = isPastDue(invoice.status, invoice.dueDate);
  return {
    id: invoice._id.toString(),
    number: invoice.number,
    project: invoice.project,
    issueDate: invoice.issueDate.toISOString().slice(0, 10),
    dueDate: invoice.dueDate.toISOString().slice(0, 10),
    items: invoice.items.map((item) => ({
      description: item.description,
      hsnSac: item.hsnSac,
      quantity: item.quantity,
      ratePaise: item.ratePaise,
      gstRate: item.gstRate,
    })),
    gstMode: invoice.gstMode,
    notes: invoice.notes,
    signature: invoice.signature,
    status: invoice.status,
    pastDue,
    subtotalPaise: invoice.subtotalPaise,
    cgstPaise: invoice.cgstPaise,
    sgstPaise: invoice.sgstPaise,
    igstPaise: invoice.igstPaise,
    taxPaise: invoice.taxPaise,
    totalPaise: invoice.totalPaise,
    paidAt: invoice.paidAt ?? null,
    ...(invoice.publicToken ? { publicToken: invoice.publicToken } : {}),
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
    client: {
      id: client._id.toString(),
      name: client.name,
      email: client.email,
      phone: client.phone,
      address: client.address,
      website: client.website,
      gstin: client.gstin,
      state: client.state,
    },
  };
}

export function calculateForWrite(
  items: InvoiceItem[],
  gstMode: GstMode,
): ReturnType<typeof calculateInvoiceTotals> {
  return calculateInvoiceTotals(items, gstMode);
}

export async function assertOwnedClient(
  ownerId: string,
  clientId: string,
): Promise<ClientDocument> {
  const client = await ClientModel.findOne({ _id: clientId, owner: ownerId });
  if (!client) throw new ApiError(400, 'Select a saved client that belongs to your workspace');
  return client;
}

async function maxExistingInvoiceSequence(ownerId: string): Promise<number> {
  const existingInvoices = await InvoiceModel.find({
    owner: ownerId,
    number: /^INV-\d+$/,
  })
    .select('number')
    .lean();

  let maxSeq = 0;
  for (const doc of existingInvoices) {
    const match = /^INV-(\d+)$/.exec(doc.number);
    if (match?.[1]) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isSafeInteger(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return maxSeq;
}

export async function syncInvoiceSequence(ownerId: string): Promise<number> {
  const [count, maxExistingInvNum] = await Promise.all([
    InvoiceModel.countDocuments({ owner: ownerId }),
    maxExistingInvoiceSequence(ownerId),
  ]);
  const nextFloor = Math.max(1001 + count, maxExistingInvNum + 1);
  await UserModel.updateOne({ _id: ownerId }, { $max: { nextInvoiceSeq: nextFloor } });
  return nextFloor;
}

export async function allocateInvoiceNumber(ownerId: string): Promise<string> {
  const existingUser = await UserModel.findById(ownerId).select('nextInvoiceSeq').lean();
  if (!existingUser) throw new ApiError(401, 'Account not found', 'UNAUTHORIZED');
  if (existingUser.nextInvoiceSeq === undefined || existingUser.nextInvoiceSeq < 1001) {
    await syncInvoiceSequence(ownerId);
  }

  let updated = await UserModel.findOneAndUpdate(
    { _id: ownerId },
    { $inc: { nextInvoiceSeq: 1 } },
    { returnDocument: 'before' },
  ).select('nextInvoiceSeq');

  if (!updated) throw new ApiError(401, 'Account not found', 'UNAUTHORIZED');

  if (updated.nextInvoiceSeq === undefined || updated.nextInvoiceSeq < 1001) {
    await syncInvoiceSequence(ownerId);
    updated = await UserModel.findOneAndUpdate(
      { _id: ownerId },
      { $inc: { nextInvoiceSeq: 1 } },
      { returnDocument: 'before' },
    ).select('nextInvoiceSeq');
    if (!updated) throw new ApiError(401, 'Account not found', 'UNAUTHORIZED');
  }

  const sequence = Math.max(1001, updated.nextInvoiceSeq ?? 1001);
  return `INV-${sequence}`;
}

export async function generateInvoiceNumber(ownerId: string): Promise<string> {
  const [user, count, maxExistingInvNum] = await Promise.all([
    UserModel.findById(ownerId).select('nextInvoiceSeq').lean(),
    InvoiceModel.countDocuments({ owner: ownerId }),
    maxExistingInvoiceSequence(ownerId),
  ]);

  let sequence = Math.max(1001, user?.nextInvoiceSeq ?? 1001, 1001 + count, maxExistingInvNum + 1);

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = `INV-${sequence}`;
    const exists = await InvoiceModel.exists({ owner: ownerId, number: candidate });
    if (!exists) return candidate;
    sequence += 1;
  }

  return `INV-${Date.now()}`;
}

export function parseInvoiceDates(issueDate: string, dueDate: string) {
  return {
    issueDate: parseDateOnly(issueDate),
    dueDate: parseDateOnly(dueDate),
  };
}

export function statusMatch(status: 'all' | 'draft' | 'open' | 'paid' | 'past_due') {
  const today = startOfTodayUtc();
  switch (status) {
    case 'draft':
      return { status: 'draft' as const };
    case 'paid':
      return { status: 'paid' as const };
    case 'open':
      return { status: 'open' as const, dueDate: mongoose.trusted({ $gte: today }) };
    case 'past_due':
      return { status: 'open' as const, dueDate: mongoose.trusted({ $lt: today }) };
    default:
      return {};
  }
}

export async function buildInvoiceSearchFilter(
  ownerId: string,
  query: string | undefined,
  clientId?: string,
): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = { owner: ownerId };
  if (clientId) filter.client = clientId;
  const term = query?.trim();
  if (!term) return filter;

  const safe = new RegExp(escapeRegex(term), 'i');
  const clientIds = await ClientModel.find({
    owner: ownerId,
    $or: [{ name: safe }, { email: safe }, { phone: safe }],
  }).distinct('_id');

  filter.$or = [
    { number: safe },
    { project: safe },
    ...(clientIds.length ? [{ client: mongoose.trusted({ $in: clientIds }) }] : []),
  ];
  return filter;
}

export async function buildInvoiceAggregateMatch(
  ownerId: string,
  query: string | undefined,
  clientId?: string,
): Promise<Record<string, unknown>> {
  const match: Record<string, unknown> = { owner: new Types.ObjectId(ownerId) };
  if (clientId) match.client = new Types.ObjectId(clientId);
  const term = query?.trim();
  if (!term) return match;

  const safe = new RegExp(escapeRegex(term), 'i');
  const clientIds = await ClientModel.find({
    owner: ownerId,
    $or: [{ name: safe }, { email: safe }, { phone: safe }],
  }).distinct('_id');

  match.$or = [
    { number: safe },
    { project: safe },
    ...(clientIds.length ? [{ client: { $in: clientIds } }] : []),
  ];
  return match;
}

export async function findOwnedInvoice(ownerId: string, invoiceId: string) {
  if (!Types.ObjectId.isValid(invoiceId)) throw new ApiError(404, 'Invoice not found');
  const invoice = await InvoiceModel.findOne({ _id: invoiceId, owner: ownerId }).populate('client');
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  return invoice;
}

export function duplicateNumberError(): ApiError {
  return new ApiError(409, 'That invoice number is already in use. Choose another.');
}

export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: number }).code === 11000
  );
}

export type InvoiceResponse = ReturnType<typeof toInvoiceResponse>;
