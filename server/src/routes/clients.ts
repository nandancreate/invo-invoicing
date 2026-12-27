import { Router } from 'express';
import { Types } from 'mongoose';
import { ApiError } from '../lib/api-error.js';
import { requireAuth } from '../middleware/auth.js';
import { ClientModel, type ClientDocument } from '../models/client.js';
import { InvoiceModel } from '../models/invoice.js';
import { clientQuerySchema, clientWriteSchema } from '../schemas/client.js';
import { escapeRegex } from '../services/invoice.js';

export const clientsRouter = Router();

clientsRouter.use(requireAuth);

function toClientResponse(client: ClientDocument) {
  return {
    id: client._id.toString(),
    name: client.name,
    email: client.email,
    phone: client.phone,
    address: client.address,
    website: client.website,
    gstin: client.gstin,
    state: client.state,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
  };
}

clientsRouter.get('/', async (request, response) => {
  const query = clientQuerySchema.parse(request.query);
  const filter: Record<string, unknown> = { owner: request.userId };
  if (query.q) {
    const safe = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [
      { name: safe },
      { email: safe },
      { phone: safe },
      { website: safe },
      { gstin: safe },
      { state: safe },
    ];
  }

  const clients = await ClientModel.find(filter).sort({ name: 1 });
  const summaries = await InvoiceModel.aggregate<{
    _id: Types.ObjectId;
    invoiceCount: number;
    billedPaise: number;
  }>([
    { $match: { owner: new Types.ObjectId(request.userId) } },
    {
      $group: {
        _id: '$client',
        invoiceCount: { $sum: 1 },
        billedPaise: { $sum: '$totalPaise' },
      },
    },
  ]);
  const summaryMap = new Map(summaries.map((item) => [item._id.toString(), item]));

  response.json({
    clients: clients.map((client) => {
      const summary = summaryMap.get(client._id.toString());
      return {
        ...toClientResponse(client),
        invoiceCount: summary?.invoiceCount ?? 0,
        billedPaise: summary?.billedPaise ?? 0,
      };
    }),
  });
});

clientsRouter.post('/', async (request, response) => {
  const input = clientWriteSchema.parse(request.body);
  const client = await ClientModel.create({ owner: request.userId, ...input });
  response.status(201).json({ client: toClientResponse(client) });
});

clientsRouter.get('/:id', async (request, response) => {
  if (!Types.ObjectId.isValid(request.params.id)) throw new ApiError(404, 'Client not found');
  const client = await ClientModel.findOne({
    _id: request.params.id,
    owner: request.userId,
  });
  if (!client) throw new ApiError(404, 'Client not found');
  response.json({ client: toClientResponse(client) });
});

clientsRouter.put('/:id', async (request, response) => {
  if (!Types.ObjectId.isValid(request.params.id)) throw new ApiError(404, 'Client not found');
  const input = clientWriteSchema.parse(request.body);
  const client = await ClientModel.findOneAndUpdate(
    { _id: request.params.id, owner: request.userId },
    { $set: input },
    { returnDocument: 'after', runValidators: true },
  );
  if (!client) throw new ApiError(404, 'Client not found');
  response.json({ client: toClientResponse(client) });
});

clientsRouter.delete('/:id', async (request, response) => {
  if (!Types.ObjectId.isValid(request.params.id)) throw new ApiError(404, 'Client not found');
  const used = await InvoiceModel.exists({ client: request.params.id, owner: request.userId });
  if (used) {
    throw new ApiError(409, 'This client has invoices. Delete or reassign those invoices first.');
  }
  const result = await ClientModel.deleteOne({
    _id: request.params.id,
    owner: request.userId,
  });
  if (result.deletedCount === 0) throw new ApiError(404, 'Client not found');
  response.status(204).end();
});
