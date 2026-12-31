import { PassThrough, Writable } from 'node:stream';
import PDFDocument from 'pdfkit';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInvoicePdf } from '../src/lib/pdf.js';
import { ClientModel } from '../src/models/client.js';
import type { InvoiceResponse } from '../src/services/invoice.js';
import {
  agent,
  app,
  clearDatabase,
  connectTestDatabase,
  createClient,
  createInvoice,
  disconnectTestDatabase,
  getCsrf,
  registerUser,
  request,
} from './helpers.js';

const appInstance = app();

beforeAll(connectTestDatabase);
afterAll(disconnectTestDatabase);
beforeEach(clearDatabase);

afterEach(() => {
  vi.restoreAllMocks();
});

function sampleInvoiceResponse(): InvoiceResponse {
  return {
    id: '507f1f77bcf86cd799439011',
    number: 'INV-1001',
    project: 'Brand Identity',
    issueDate: '2026-01-10',
    dueDate: '2026-01-25',
    items: [
      {
        description: 'Design system',
        hsnSac: '998314',
        quantity: 2,
        ratePaise: 50_000,
        gstRate: 18,
      },
    ],
    gstMode: 'intra',
    notes: 'Thank you',
    signature: 'Aarav Mehta',
    status: 'open',
    pastDue: false,
    subtotalPaise: 100_000,
    cgstPaise: 9_000,
    sgstPaise: 9_000,
    igstPaise: 0,
    taxPaise: 18_000,
    totalPaise: 118_000,
    paidAt: null,
    createdAt: new Date('2026-01-10T00:00:00.000Z'),
    updatedAt: new Date('2026-01-10T00:00:00.000Z'),
    client: {
      id: '507f1f77bcf86cd799439012',
      name: 'Northstar Labs',
      email: 'accounts@northstar.test',
      phone: '+91 99000 11111',
      address: 'Bengaluru, Karnataka',
      website: 'northstar.test',
      gstin: '29ABCDE1234F1Z5',
      state: 'Karnataka',
    },
  };
}

async function fetchBinary(agentOrReq: ReturnType<typeof request> | ReturnType<typeof agent>, path: string) {
  return agentOrReq
    .get(path)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer | string) => {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
      });
      res.on('end', () => callback(null, Buffer.concat(chunks)));
      res.on('error', (error) => callback(error, Buffer.alloc(0)));
    });
}

describe('/api/me profile and defaults', () => {
  it('rejects unauthenticated GET and PATCH /api/me with 401', async () => {
    const anon = agent(appInstance);
    await anon.get('/api/me').expect(401);

    const csrf = await getCsrf(anon);
    await anon.patch('/api/me').set('x-csrf-token', csrf).send({ name: 'Hacker' }).expect(401);
  });

  it('returns profile without passwordHash and updates name, business, bank, and defaults', async () => {
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { name: 'Initial Name', email: 'me-profile@example.com' });

    const initial = await authAgent.get('/api/me').expect(200);
    expect(initial.body.user).toMatchObject({
      name: 'Initial Name',
      email: 'me-profile@example.com',
    });
    expect(initial.body.user).not.toHaveProperty('passwordHash');

    const csrf = await getCsrf(authAgent);
    const updated = await authAgent
      .patch('/api/me')
      .set('x-csrf-token', csrf)
      .send({
        name: 'Aarav Updated',
        business: {
          name: 'Kite Design LLP',
          email: 'billing@kitedesign.example',
          phone: '+91 98111 22233',
          address: 'MG Road, Bengaluru',
          website: 'kitedesign.example',
          gstin: '29abcde1234f1z5',
          signature: 'Aarav M.',
        },
        bank: {
          accountName: 'Kite Design LLP',
          bankName: 'ICICI Bank',
          accountNumber: '000123456789',
          ifsc: 'icic0000001',
          upiId: 'kite@icici',
        },
        defaults: {
          invoicePrefix: 'kite',
          paymentTerms: 'Net 30',
          defaultGstRate: 12,
        },
      })
      .expect(200);

    expect(updated.body.user).not.toHaveProperty('passwordHash');
    expect(updated.body.user).toMatchObject({
      name: 'Aarav Updated',
      business: {
        name: 'Kite Design LLP',
        email: 'billing@kitedesign.example',
        phone: '+91 98111 22233',
        address: 'MG Road, Bengaluru',
        website: 'kitedesign.example',
        gstin: '29ABCDE1234F1Z5',
        signature: 'Aarav M.',
      },
      bank: {
        accountName: 'Kite Design LLP',
        bankName: 'ICICI Bank',
        accountNumber: '000123456789',
        ifsc: 'ICIC0000001',
        upiId: 'kite@icici',
      },
      defaults: {
        invoicePrefix: 'KITE',
        paymentTerms: 'Net 30',
        defaultGstRate: 12,
      },
    });

    const refetched = await authAgent.get('/api/me').expect(200);
    expect(refetched.body.user).toMatchObject(updated.body.user);
  });

  it('rejects invalid PATCH /api/me payloads with 400', async () => {
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'me-invalid@example.com' });
    const csrf = await getCsrf(authAgent);

    const invalidPayloads: Array<Record<string, unknown>> = [
      { name: 'A' },
      { business: { email: 'not-an-email' } },
      { defaults: { paymentTerms: 'Net 90' } },
      { defaults: { defaultGstRate: 28 } },
      { defaults: { invoicePrefix: '' } },
    ];

    for (const payload of invalidPayloads) {
      await authAgent.patch('/api/me').set('x-csrf-token', csrf).send(payload).expect(400);
    }
  });
});

describe('invoice PDF generation and error handling', () => {
  it('streams a valid PDF with attachment headers for GET /api/invoices/:id/pdf', async () => {
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'pdf-owner@example.com' });
    const client = await createClient(authAgent);
    const created = await createInvoice(authAgent, client.id, { number: 'INV-2026-01' });
    expect(created.status).toBe(201);
    const invoiceId = created.body.invoice.id as string;

    const pdfRes = await fetchBinary(authAgent, `/api/invoices/${invoiceId}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/^application\/pdf/);
    expect(pdfRes.headers['content-disposition']).toMatch(/attachment;\s*filename="INV-2026-01\.pdf"/);

    const buffer = pdfRes.body as Buffer;
    expect(buffer.length).toBeGreaterThan(500);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.toString('ascii')).toContain('%%EOF');
  });

  it('returns 500 JSON (never application/pdf) when invoice client document is missing', async () => {
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'pdf-missing-client@example.com' });
    const client = await createClient(authAgent);
    const created = await createInvoice(authAgent, client.id, { status: 'open' });
    expect(created.status).toBe(201);
    const invoiceId = created.body.invoice.id as string;

    const csrf = await getCsrf(authAgent);
    const shareRes = await authAgent
      .post(`/api/invoices/${invoiceId}/share`)
      .set('x-csrf-token', csrf)
      .expect(200);
    const publicToken = shareRes.body.publicToken as string;

    await ClientModel.deleteOne({ _id: client.id });

    const privateRes = await authAgent.get(`/api/invoices/${invoiceId}/pdf`).expect(500);
    expect(privateRes.headers['content-type']).toMatch(/application\/json/);
    expect(privateRes.headers['content-type']).not.toMatch(/application\/pdf/);
    expect(privateRes.body.message).toBe('Invoice client missing');

    const publicRes = await request(appInstance)
      .get(`/api/public/invoices/${publicToken}/pdf`)
      .expect(500);
    expect(publicRes.headers['content-type']).toMatch(/application\/json/);
    expect(publicRes.headers['content-type']).not.toMatch(/application\/pdf/);
    expect(publicRes.body.message).toBe('Invoice client missing');
  });

  it('rejects createInvoicePdf cleanly on PDFDocument error, stream error, and premature close', async () => {
    const invoice = sampleInvoiceResponse();
    const owner = { name: 'Studio Owner', email: 'owner@example.com' };

    // 1. Happy path resolves cleanly.
    const goodStream = new PassThrough();
    const collected: Buffer[] = [];
    goodStream.on('data', (chunk: Buffer) => collected.push(chunk));
    await expect(createInvoicePdf(invoice, owner, goodStream)).resolves.toBeUndefined();
    expect(Buffer.concat(collected).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 2. Target writable stream emits error.
    const errorStream = new Writable({
      write(_chunk, _encoding, callback) {
        callback(new Error('Target write failure'));
      },
    });
    await expect(createInvoicePdf(invoice, owner, errorStream)).rejects.toThrow(
      'Target write failure',
    );

    // 3. Target stream closes prematurely before finish.
    const closingStream = new PassThrough();
    queueMicrotask(() => {
      closingStream.emit('close');
    });
    await expect(createInvoicePdf(invoice, owner, closingStream)).rejects.toThrow(
      'PDF output stream closed before completion',
    );

    // 4. PDFDocument emits error.
    const docErrorStream = new PassThrough();
    vi.spyOn(PDFDocument.prototype, 'end').mockImplementationOnce(function (
      this: PDFKit.PDFDocument,
    ) {
      this.emit('error', new Error('Simulated PDFDocument error'));
      return this;
    });
    await expect(createInvoicePdf(invoice, owner, docErrorStream)).rejects.toThrow(
      'Simulated PDFDocument error',
    );
  });
});
