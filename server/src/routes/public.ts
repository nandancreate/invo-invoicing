import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { isTest } from '../config/env.js';
import { ApiError } from '../lib/api-error.js';
import { createInvoicePdf, type PdfOwnerInput } from '../lib/pdf.js';
import { InvoiceModel, type InvoiceDocument } from '../models/invoice.js';
import { UserModel, type UserDocument } from '../models/user.js';
import { toInvoiceResponse } from '../services/invoice.js';

export const publicRouter = Router();

// Default in-memory express-rate-limit counters reset per serverless instance cold start.
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { message: 'Too many requests. Please wait and try again.', code: 'RATE_LIMITED' },
});

publicRouter.use(publicLimiter);

const PUBLIC_TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

function toPublicBusiness(owner: UserDocument) {
  return {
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
  };
}

function toPublicPdfOwner(owner: UserDocument): PdfOwnerInput {
  const publicBiz = toPublicBusiness(owner);
  return {
    name: publicBiz.name,
    business: {
      name: publicBiz.name,
      address: publicBiz.address,
      website: publicBiz.website,
      gstin: publicBiz.gstin,
      signature: publicBiz.signature,
    },
    bank: publicBiz.bank,
  };
}

async function findPublicInvoiceAndOwner(token: string) {
  if (!PUBLIC_TOKEN_PATTERN.test(token)) {
    throw new ApiError(404, 'Invoice not found');
  }

  const invoice = await InvoiceModel.findOne({ publicToken: token }).populate('client');
  if (!invoice || invoice.status === 'draft') {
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
    business: toPublicBusiness(owner),
  });
});

publicRouter.get('/invoices/:token/pdf', async (request, response) => {
  const { invoice, owner } = await findPublicInvoiceAndOwner(request.params.token);
  const invoiceResponse = toInvoiceResponse(invoice);
  const safeNumber = invoice.number.replace(/[^A-Z0-9_-]/gi, '-');

  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader('Content-Disposition', `attachment; filename="${safeNumber}.pdf"`);
  response.setHeader('Cache-Control', 'private, no-store');

  try {
    await createInvoicePdf(invoiceResponse, toPublicPdfOwner(owner), response);
  } catch (error) {
    if (!response.headersSent) {
      response.removeHeader('Content-Type');
      response.removeHeader('Content-Disposition');
      response.removeHeader('Cache-Control');
      throw error;
    }
    console.error('[pdf] Failed mid-stream for public invoice PDF:', error);
    if (!response.writableEnded) {
      response.end();
    }
  }
});
