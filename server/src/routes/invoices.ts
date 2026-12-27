import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { Types } from 'mongoose';
import { ApiError } from '../lib/api-error.js';
import { createInvoicePdf } from '../lib/pdf.js';
import { requireAuth } from '../middleware/auth.js';
import { InvoiceModel, type InvoiceItem } from '../models/invoice.js';
import { UserModel } from '../models/user.js';
import {
  invoiceStatusSchema,
  invoiceQuerySchema,
  invoiceWriteSchema,
  parseDateOnly,
} from '../schemas/invoice.js';
import {
  assertOwnedClient,
  buildInvoiceSearchFilter,
  calculateForWrite,
  duplicateNumberError,
  findOwnedInvoice,
  generateInvoiceNumber,
  isDuplicateKeyError,
  statusMatch,
  toInvoiceResponse,
} from '../services/invoice.js';

export const invoicesRouter = Router();

invoicesRouter.use(requireAuth);

invoicesRouter.get('/', async (request, response) => {
  const query = invoiceQuerySchema.parse(request.query);
  const baseFilter = await buildInvoiceSearchFilter(request.userId!, query.q, query.clientId);
  const listFilter = { ...baseFilter, ...statusMatch(query.status) };

  const [all, drafts, open, paid, pastDue, total, invoices] = await Promise.all([
    InvoiceModel.countDocuments(baseFilter),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('draft') }),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('open') }),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('paid') }),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('past_due') }),
    InvoiceModel.countDocuments(listFilter),
    InvoiceModel.find(listFilter)
      .sort({ issueDate: -1, createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate('client'),
  ]);

  response.json({
    invoices: invoices.map((invoice) =>
      toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
    ),
    counts: { all, draft: drafts, open, paid, pastDue },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  });
});

invoicesRouter.get('/next-number', async (request, response) => {
  response.json({ number: await generateInvoiceNumber(request.userId!) });
});

invoicesRouter.post('/', async (request, response) => {
  const input = invoiceWriteSchema.parse(request.body);
  await assertOwnedClient(request.userId!, input.client);
  const totals = calculateForWrite(input.items as InvoiceItem[], input.gstMode);

  const create = async (number: string) => {
    const invoice = new InvoiceModel({
      owner: request.userId,
      client: input.client,
      number,
      project: input.project,
      issueDate: parseDateOnly(input.issueDate),
      dueDate: parseDateOnly(input.dueDate),
      items: input.items,
      gstMode: input.gstMode,
      notes: input.notes,
      signature: input.signature,
      status: input.status,
      ...totals,
      ...(input.status === 'paid' ? { paidAt: new Date() } : {}),
    });
    await invoice.save();
    return invoice;
  };

  let invoice;
  try {
    const number = input.number || (await generateInvoiceNumber(request.userId!));
    invoice = await create(number);
  } catch (error) {
    if (isDuplicateKeyError(error) && !input.number) {
      invoice = await create(await generateInvoiceNumber(request.userId!));
    } else if (isDuplicateKeyError(error)) {
      throw duplicateNumberError();
    } else {
      throw error;
    }
  }

  await invoice.populate('client');
  response
    .status(201)
    .json({ invoice: toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument) });
});

invoicesRouter.get('/:id', async (request, response) => {
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  response.json({
    invoice: toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
  });
});

invoicesRouter.put('/:id', async (request, response) => {
  const input = invoiceWriteSchema.parse(request.body);
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  await assertOwnedClient(request.userId!, input.client);
  const totals = calculateForWrite(input.items as InvoiceItem[], input.gstMode);

  invoice.set({
    client: input.client,
    ...(input.number ? { number: input.number } : {}),
    project: input.project,
    issueDate: parseDateOnly(input.issueDate),
    dueDate: parseDateOnly(input.dueDate),
    items: input.items,
    gstMode: input.gstMode,
    notes: input.notes,
    signature: input.signature,
    status: input.status,
    ...totals,
    ...(input.status === 'paid'
      ? { paidAt: invoice.paidAt ?? new Date() }
      : { paidAt: undefined }),
  });

  try {
    await invoice.save();
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateNumberError();
    throw error;
  }

  await invoice.populate('client');
  response.json({
    invoice: toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
  });
});

invoicesRouter.patch('/:id/status', async (request, response) => {
  const input = invoiceStatusSchema.parse(request.body);
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  invoice.status = input.status;
  invoice.set({
    paidAt: input.status === 'paid' ? (invoice.paidAt ?? new Date()) : undefined,
  });
  await invoice.save();
  await invoice.populate('client');
  response.json({
    invoice: toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
  });
});

invoicesRouter.post('/:id/mark-paid', async (request, response) => {
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  invoice.status = 'paid';
  invoice.paidAt = invoice.paidAt ?? new Date();
  await invoice.save();
  await invoice.populate('client');
  response.json({
    invoice: toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
  });
});

invoicesRouter.post('/:id/share', async (request, response) => {
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  if (!invoice.publicToken) {
    invoice.publicToken = randomBytes(16).toString('base64url');
    await invoice.save();
  }
  response.json({ publicToken: invoice.publicToken });
});

invoicesRouter.delete('/:id', async (request, response) => {
  if (!Types.ObjectId.isValid(request.params.id)) throw new ApiError(404, 'Invoice not found');
  const result = await InvoiceModel.deleteOne({
    _id: request.params.id,
    owner: request.userId,
  });
  if (result.deletedCount === 0) throw new ApiError(404, 'Invoice not found');
  response.status(204).end();
});

invoicesRouter.get('/:id/pdf', async (request, response) => {
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  const owner = await UserModel.findById(invoice.owner);
  if (!owner) throw new ApiError(404, 'Invoice owner not found');

  const safeNumber = invoice.number.replace(/[^A-Z0-9_-]/gi, '-');
  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader('Content-Disposition', `attachment; filename="${safeNumber}.pdf"`);
  response.setHeader('Cache-Control', 'private, no-store');
  createInvoicePdf(
    toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
    owner,
    response,
  );
});
