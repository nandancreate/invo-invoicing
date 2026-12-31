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
  allocateInvoiceNumber,
  assertOwnedClient,
  buildInvoiceAggregateMatch,
  buildInvoiceSearchFilter,
  calculateForWrite,
  duplicateNumberError,
  findOwnedInvoice,
  generateInvoiceNumber,
  isDuplicateKeyError,
  startOfTodayUtc,
  statusMatch,
  syncInvoiceSequence,
  toInvoiceResponse,
} from '../services/invoice.js';

export const invoicesRouter = Router();

invoicesRouter.use(requireAuth);

invoicesRouter.get('/', async (request, response) => {
  const query = invoiceQuerySchema.parse(request.query);
  const today = startOfTodayUtc();
  const [baseFilter, aggregateMatch] = await Promise.all([
    buildInvoiceSearchFilter(request.userId!, query.q, query.clientId),
    buildInvoiceAggregateMatch(request.userId!, query.q, query.clientId),
  ]);
  const listFilter = { ...baseFilter, ...statusMatch(query.status) };

  const [all, drafts, open, paid, pastDue, total, totalsRows, invoices] = await Promise.all([
    InvoiceModel.countDocuments(baseFilter),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('draft') }),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('open') }),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('paid') }),
    InvoiceModel.countDocuments({ ...baseFilter, ...statusMatch('past_due') }),
    InvoiceModel.countDocuments(listFilter),
    InvoiceModel.aggregate<{
      _id: null;
      billedPaise: number;
      collectedPaise: number;
      openPaise: number;
      pastDuePaise: number;
    }>([
      { $match: aggregateMatch },
      {
        $group: {
          _id: null,
          billedPaise: { $sum: '$totalPaise' },
          collectedPaise: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$totalPaise', 0] },
          },
          openPaise: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$status', 'open'] }, { $gte: ['$dueDate', today] }] },
                '$totalPaise',
                0,
              ],
            },
          },
          pastDuePaise: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$status', 'open'] }, { $lt: ['$dueDate', today] }] },
                '$totalPaise',
                0,
              ],
            },
          },
        },
      },
    ]),
    InvoiceModel.find(listFilter)
      .sort({ issueDate: -1, createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate('client'),
  ]);

  const totalsRow = totalsRows[0];
  response.json({
    invoices: invoices.map((invoice) =>
      toInvoiceResponse(invoice as unknown as import('../models/invoice.js').InvoiceDocument),
    ),
    counts: { all, draft: drafts, open, paid, pastDue },
    totals: {
      billedPaise: totalsRow?.billedPaise ?? 0,
      collectedPaise: totalsRow?.collectedPaise ?? 0,
      openPaise: totalsRow?.openPaise ?? 0,
      pastDuePaise: totalsRow?.pastDuePaise ?? 0,
    },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  });
});

invoicesRouter.get('/summary', async (request, response) => {
  const today = startOfTodayUtc();
  const [row] = await InvoiceModel.aggregate<{
    _id: null;
    collectedPaise: number;
    openPaise: number;
    pastDuePaise: number;
  }>([
    { $match: { owner: new Types.ObjectId(request.userId) } },
    {
      $group: {
        _id: null,
        collectedPaise: {
          $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$totalPaise', 0] },
        },
        openPaise: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'open'] }, { $gte: ['$dueDate', today] }] },
              '$totalPaise',
              0,
            ],
          },
        },
        pastDuePaise: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'open'] }, { $lt: ['$dueDate', today] }] },
              '$totalPaise',
              0,
            ],
          },
        },
      },
    },
  ]);

  response.json({
    collectedPaise: row?.collectedPaise ?? 0,
    openPaise: row?.openPaise ?? 0,
    pastDuePaise: row?.pastDuePaise ?? 0,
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
  if (input.number) {
    try {
      invoice = await create(input.number);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw duplicateNumberError();
      throw error;
    }
  } else {
    const maxAttempts = 25;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const number = await allocateInvoiceNumber(request.userId!);
        invoice = await create(number);
        break;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        if (attempt === maxAttempts - 1) throw duplicateNumberError();
        await syncInvoiceSequence(request.userId!);
      }
    }
  }

  if (!invoice) throw duplicateNumberError();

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
  if (invoice.status === 'draft') {
    throw new ApiError(400, 'Open or mark this invoice paid before sharing a public link');
  }
  if (!invoice.publicToken) {
    invoice.publicToken = randomBytes(16).toString('base64url');
    await invoice.save();
  }
  response.json({ publicToken: invoice.publicToken });
});

invoicesRouter.post('/:id/share/rotate', async (request, response) => {
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  if (invoice.status === 'draft') {
    throw new ApiError(400, 'Open or mark this invoice paid before sharing a public link');
  }
  invoice.publicToken = randomBytes(16).toString('base64url');
  await invoice.save();
  response.json({ publicToken: invoice.publicToken });
});

invoicesRouter.delete('/:id/share', async (request, response) => {
  const invoice = await findOwnedInvoice(request.userId!, request.params.id);
  await InvoiceModel.updateOne(
    { _id: invoice._id, owner: request.userId },
    { $unset: { publicToken: 1 } },
  );
  response.status(204).end();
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

  const invoiceResponse = toInvoiceResponse(
    invoice as unknown as import('../models/invoice.js').InvoiceDocument,
  );
  const safeNumber = invoice.number.replace(/[^A-Z0-9_-]/gi, '-');
  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader('Content-Disposition', `attachment; filename="${safeNumber}.pdf"`);
  response.setHeader('Cache-Control', 'private, no-store');

  try {
    await createInvoicePdf(invoiceResponse, owner, response);
  } catch (error) {
    if (!response.headersSent) {
      response.removeHeader('Content-Type');
      response.removeHeader('Content-Disposition');
      response.removeHeader('Cache-Control');
      throw error;
    }
    console.error('[pdf] Failed mid-stream for invoice PDF:', error);
    if (!response.writableEnded) {
      response.end();
    }
  }
});
