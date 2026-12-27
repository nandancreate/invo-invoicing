import { Router } from 'express';
import { ApiError } from '../lib/api-error.js';
import { createInvoicePdf } from '../lib/pdf.js';
import { InvoiceModel, type InvoiceDocument } from '../models/invoice.js';
import { UserModel } from '../models/user.js';
import { toInvoiceResponse } from '../services/invoice.js';

export const publicRouter = Router();

const PUBLIC_TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

async function findPublicInvoiceAndOwner(token: string) {
  if (!PUBLIC_TOKEN_PATTERN.test(token)) {
    throw new ApiError(404, 'Invoice not found');
  }

  const invoice = await InvoiceModel.findOne({ publicToken: token }).populate('client');
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found');
  }

  const owner = await UserModel.findById(invoice.owner);
  if (!owner) {
    throw new ApiError(404, 'Invoice not found');
  }

  return {
    invoice: invoice as unknown as InvoiceDocument,
    owner,
  };
}

publicRouter.get('/invoices/:token', async (request, response) => {
  const { invoice, owner } = await findPublicInvoiceAndOwner(request.params.token);

  response.setHeader('Cache-Control', 'private, no-store');
  response.json({
    invoice: toInvoiceResponse(invoice),
    business: {
      name: owner.business?.name || owner.name,
      address: owner.business?.address || '',
      website: owner.business?.website || '',
      gstin: owner.business?.gstin || '',
      signature: owner.business?.signature || '',
      bank: {
        accountName: owner.bank?.accountName || '',
        bankName: owner.bank?.bankName || '',
        accountNumber: owner.bank?.accountNumber || '',
        ifsc: owner.bank?.ifsc || '',
        upiId: owner.bank?.upiId || '',
      },
    },
  });
});

publicRouter.get('/invoices/:token/pdf', async (request, response) => {
  const { invoice, owner } = await findPublicInvoiceAndOwner(request.params.token);
  const safeNumber = invoice.number.replace(/[^A-Z0-9_-]/gi, '-');

  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader('Content-Disposition', `attachment; filename="${safeNumber}.pdf"`);
  response.setHeader('Cache-Control', 'private, no-store');
  createInvoicePdf(toInvoiceResponse(invoice), owner, response);
});
