import { inflateSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InvoiceModel } from '../src/models/invoice.js';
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

function extractPdfText(pdfBuffer: Buffer): string {
  const chunks: string[] = [pdfBuffer.toString('latin1')];
  let offset = 0;

  while (offset < pdfBuffer.length) {
    const streamMarker = pdfBuffer.indexOf('stream', offset, 'ascii');
    if (streamMarker === -1) break;

    let dataStart = streamMarker + 6;
    if (pdfBuffer[dataStart] === 0x0d && pdfBuffer[dataStart + 1] === 0x0a) {
      dataStart += 2;
    } else if (pdfBuffer[dataStart] === 0x0a || pdfBuffer[dataStart] === 0x0d) {
      dataStart += 1;
    } else {
      offset = dataStart;
      continue;
    }

    const endStream = pdfBuffer.indexOf('endstream', dataStart, 'ascii');
    if (endStream === -1) break;

    let dataEnd = endStream;
    if (pdfBuffer[dataEnd - 1] === 0x0a) dataEnd -= 1;
    if (pdfBuffer[dataEnd - 1] === 0x0d) dataEnd -= 1;

    const rawStream = pdfBuffer.subarray(dataStart, dataEnd);
    try {
      const inflated = inflateSync(rawStream).toString('latin1');
      chunks.push(inflated);

      // Decode PDF hex string tokens (<...>) in case PDFKit emits hex-encoded text.
      const hexMatches = inflated.matchAll(/<([0-9a-fA-F]+)>/g);
      for (const match of hexMatches) {
        const hex = match[1];
        if (!hex || hex.length % 2 !== 0) continue;
        const decoded = Buffer.from(hex, 'hex').toString('latin1');
        chunks.push(decoded);
      }
    } catch {
      chunks.push(rawStream.toString('latin1'));
    }

    offset = endStream + 9;
  }

  return chunks.join('\n');
}

async function fetchPdfBuffer(path: string) {
  return request(appInstance)
    .get(path)
    .buffer(true)
    .parse((res, callback) => {
      const parts: Buffer[] = [];
      res.on('data', (chunk: Buffer | string) => {
        parts.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
      });
      res.on('end', () => {
        callback(null, Buffer.concat(parts));
      });
      res.on('error', (error) => {
        callback(error, Buffer.alloc(0));
      });
    });
}

describe('public invoice sharing & redaction', () => {
  it('does not generate publicToken on draft creation and rejects sharing/viewing drafts', async () => {
    const ownerAgent = agent(appInstance);
    await registerUser(ownerAgent, { email: 'draft-owner@example.com' });
    const client = await createClient(ownerAgent);

    const created = await createInvoice(ownerAgent, client.id, { status: 'draft' });
    expect(created.status).toBe(201);
    expect(created.body.invoice.status).toBe('draft');
    expect(created.body.invoice.publicToken).toBeUndefined();

    const invoiceId = created.body.invoice.id as string;
    const storedDraft = await InvoiceModel.findById(invoiceId).lean();
    expect(storedDraft?.publicToken).toBeUndefined();

    const csrf = await getCsrf(ownerAgent);
    const shareRes = await ownerAgent
      .post(`/api/invoices/${invoiceId}/share`)
      .set('x-csrf-token', csrf)
      .expect(400);
    expect(shareRes.body.message).toMatch(/draft|open|paid/i);

    await ownerAgent
      .post(`/api/invoices/${invoiceId}/share/rotate`)
      .set('x-csrf-token', csrf)
      .expect(400);

    // Even if a draft somehow had a token in DB, public JSON & PDF routes must reject it with 404.
    const forcedToken = 'forced_draft_token_1234';
    await InvoiceModel.updateOne({ _id: invoiceId }, { $set: { publicToken: forcedToken } });

    await request(appInstance).get(`/api/public/invoices/${forcedToken}`).expect(404);
    await request(appInstance).get(`/api/public/invoices/${forcedToken}/pdf`).expect(404);
  });

  it('returns 404 for malformed, invalid, and unknown public tokens', async () => {
    const badTokens = ['short', 'bad!token$123', 'a'.repeat(65), 'unknown_valid_token_987654'];

    for (const token of badTokens) {
      await request(appInstance).get(`/api/public/invoices/${encodeURIComponent(token)}`).expect(404);
      await request(appInstance)
        .get(`/api/public/invoices/${encodeURIComponent(token)}/pdf`)
        .expect(404);
    }
  });

  it('supports share, rotate, and revoke lifecycle for open and paid invoices', async () => {
    const ownerAgent = agent(appInstance);
    await registerUser(ownerAgent, { email: 'share-owner@example.com' });
    const client = await createClient(ownerAgent);

    const openRes = await createInvoice(ownerAgent, client.id, { status: 'open' });
    expect(openRes.status).toBe(201);
    const openId = openRes.body.invoice.id as string;

    const csrf = await getCsrf(ownerAgent);
    const share1 = await ownerAgent
      .post(`/api/invoices/${openId}/share`)
      .set('x-csrf-token', csrf)
      .expect(200);
    const firstToken = share1.body.publicToken as string;
    expect(firstToken).toMatch(/^[A-Za-z0-9_-]{8,64}$/);

    // Idempotent share returns the same token.
    const shareAgain = await ownerAgent
      .post(`/api/invoices/${openId}/share`)
      .set('x-csrf-token', csrf)
      .expect(200);
    expect(shareAgain.body.publicToken).toBe(firstToken);

    const publicJson1 = await request(appInstance).get(`/api/public/invoices/${firstToken}`).expect(200);
    expect(publicJson1.body.invoice.id).toBe(openId);

    const publicPdf1 = await fetchPdfBuffer(`/api/public/invoices/${firstToken}/pdf`);
    expect(publicPdf1.status).toBe(200);
    expect(publicPdf1.headers['content-type']).toMatch(/application\/pdf/);
    expect((publicPdf1.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Rotate replaces old token.
    const rotated = await ownerAgent
      .post(`/api/invoices/${openId}/share/rotate`)
      .set('x-csrf-token', csrf)
      .expect(200);
    const rotatedToken = rotated.body.publicToken as string;
    expect(rotatedToken).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(rotatedToken).not.toBe(firstToken);

    await request(appInstance).get(`/api/public/invoices/${firstToken}`).expect(404);
    await request(appInstance).get(`/api/public/invoices/${firstToken}/pdf`).expect(404);
    await request(appInstance).get(`/api/public/invoices/${rotatedToken}`).expect(200);

    // Revoke deletes token.
    await ownerAgent
      .delete(`/api/invoices/${openId}/share`)
      .set('x-csrf-token', csrf)
      .expect(204);

    await request(appInstance).get(`/api/public/invoices/${rotatedToken}`).expect(404);
    await request(appInstance).get(`/api/public/invoices/${rotatedToken}/pdf`).expect(404);

    const afterRevoke = await ownerAgent.get(`/api/invoices/${openId}`).expect(200);
    expect(afterRevoke.body.invoice.publicToken).toBeUndefined();

    // Paid invoices can also be shared.
    const paidRes = await createInvoice(ownerAgent, client.id, { status: 'paid' });
    expect(paidRes.status).toBe(201);
    const paidId = paidRes.body.invoice.id as string;

    const paidShare = await ownerAgent
      .post(`/api/invoices/${paidId}/share`)
      .set('x-csrf-token', csrf)
      .expect(200);
    const paidToken = paidShare.body.publicToken as string;
    const publicPaid = await request(appInstance).get(`/api/public/invoices/${paidToken}`).expect(200);
    expect(publicPaid.body.invoice.status).toBe('paid');
  });

  it('omits owner PII from both public invoice JSON and public PDF streams', async () => {
    const ownerLoginEmail = 'private-owner-login@secret-domain.test';
    const ownerBizEmail = 'private-biz-contact@secret-domain.test';
    const ownerBizPhone = '+91-98765-43210';
    const bizName = 'Acme Drafting Studio';
    const clientName = 'Zenith Robotics Pvt Ltd';

    const ownerAgent = agent(appInstance);
    await registerUser(ownerAgent, {
      name: 'Private Owner Name',
      email: ownerLoginEmail,
    });

    const csrf = await getCsrf(ownerAgent);
    await ownerAgent
      .patch('/api/me')
      .set('x-csrf-token', csrf)
      .send({
        business: {
          name: bizName,
          email: ownerBizEmail,
          phone: ownerBizPhone,
          address: '42 Indiranagar, Bengaluru',
          website: 'acmedrafting.example',
          gstin: '29AAACB1234C1Z1',
          signature: 'Authorized Signatory',
        },
        bank: {
          accountName: bizName,
          bankName: 'HDFC Bank',
          accountNumber: '123456789012',
          ifsc: 'HDFC0000123',
          upiId: 'acme@hdfcbank',
        },
      })
      .expect(200);

    const client = await createClient(ownerAgent, { name: clientName });
    const created = await createInvoice(ownerAgent, client.id, {
      number: 'INV-9091',
      status: 'open',
    });
    expect(created.status).toBe(201);
    const invoiceId = created.body.invoice.id as string;

    const share = await ownerAgent
      .post(`/api/invoices/${invoiceId}/share`)
      .set('x-csrf-token', csrf)
      .expect(200);
    const token = share.body.publicToken as string;

    // 1. Check JSON redaction.
    const jsonRes = await request(appInstance).get(`/api/public/invoices/${token}`).expect(200);
    expect(jsonRes.body.business).toMatchObject({
      name: bizName,
      address: '42 Indiranagar, Bengaluru',
      website: 'acmedrafting.example',
      gstin: '29AAACB1234C1Z1',
    });
    expect(jsonRes.body.business).not.toHaveProperty('email');
    expect(jsonRes.body.business).not.toHaveProperty('phone');

    const serializedJson = JSON.stringify(jsonRes.body);
    expect(serializedJson).not.toContain(ownerLoginEmail);
    expect(serializedJson).not.toContain(ownerBizEmail);
    expect(serializedJson).not.toContain(ownerBizPhone);

    // 2. Check PDF content redaction by inflating FlateDecode streams.
    const pdfRes = await fetchPdfBuffer(`/api/public/invoices/${token}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/application\/pdf/);

    const pdfBuffer = pdfRes.body as Buffer;
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const extracted = extractPdfText(pdfBuffer);
    expect(extracted).toContain(bizName);
    expect(extracted).toContain('INV-9091');
    expect(extracted).toContain(clientName);

    expect(extracted).not.toContain(ownerLoginEmail);
    expect(extracted).not.toContain(ownerBizEmail);
    expect(extracted).not.toContain(ownerBizPhone);
  });
});
