import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import apiHandler from '../api/index.js';
import * as dbConnect from '../src/db/connect.js';
import { CSRF_COOKIE, REFRESH_COOKIE } from '../src/lib/auth.js';
import { UserModel } from '../src/models/user.js';
import {
  agent,
  app,
  clearDatabase,
  connectTestDatabase,
  cookieValue,
  createClient,
  createInvoice,
  disconnectTestDatabase,
  getCsrf,
  registerUser,
  request,
} from './helpers.js';

const appInstance = app();
const originalNodeEnv = process.env.NODE_ENV;
const originalDemoFlag = process.env.ENABLE_DEMO_WORKSPACE;

beforeAll(connectTestDatabase);
afterAll(disconnectTestDatabase);
beforeEach(clearDatabase);

afterEach(() => {
  vi.restoreAllMocks();
  process.env.NODE_ENV = originalNodeEnv;
  if (originalDemoFlag === undefined) {
    delete process.env.ENABLE_DEMO_WORKSPACE;
  } else {
    process.env.ENABLE_DEMO_WORKSPACE = originalDemoFlag;
  }
});

describe('workspace gating, auth concurrency, invoice sequences, aggregates, and health', () => {
  it('gates POST /api/auth/workspace behind ENABLE_DEMO_WORKSPACE and never falls back to a real user', async () => {
    // 1. Disabled explicitly -> 404
    process.env.ENABLE_DEMO_WORKSPACE = 'false';
    const disabledAgent = agent(appInstance);
    const disabledCsrf = await getCsrf(disabledAgent);
    await disabledAgent
      .post('/api/auth/workspace')
      .set('x-csrf-token', disabledCsrf)
      .expect(404);

    // 2. Production without flag -> 404
    delete process.env.ENABLE_DEMO_WORKSPACE;
    process.env.NODE_ENV = 'production';
    const prodAgent = agent(appInstance);
    const prodCsrf = await getCsrf(prodAgent);
    await prodAgent.post('/api/auth/workspace').set('x-csrf-token', prodCsrf).expect(404);

    // 3. Enabled with an existing real user -> creates/uses demo@ledgerly.app, never real customer
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_DEMO_WORKSPACE = 'true';

    const realAgent = agent(appInstance);
    await registerUser(realAgent, { name: 'Real Customer', email: 'real-customer@example.com' });

    const wsAgent = agent(appInstance);
    const wsCsrf = await getCsrf(wsAgent);
    const wsRes = await wsAgent
      .post('/api/auth/workspace')
      .set('x-csrf-token', wsCsrf)
      .expect(200);

    expect(wsRes.body.user.email).toBe('demo@ledgerly.app');
    expect(wsRes.body.user.email).not.toBe('real-customer@example.com');
  });

  it('allows only one concurrent POST /api/auth/refresh and revokes sessions on replay', async () => {
    const testAgent = agent(appInstance);
    const { response } = await registerUser(testAgent, { email: 'concurrent-refresh@example.com' });
    const refreshToken = cookieValue(response, REFRESH_COOKIE);
    expect(refreshToken).toBeTruthy();

    const csrfResponse = await testAgent.get('/api/auth/csrf').expect(200);
    const csrfToken = csrfResponse.body.token as string;
    const csrfCookie = cookieValue(csrfResponse, CSRF_COOKIE) ?? csrfToken;

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(appInstance)
          .post('/api/auth/refresh')
          .set('Cookie', `${REFRESH_COOKIE}=${refreshToken}; ${CSRF_COOKIE}=${csrfCookie}`)
          .set('x-csrf-token', csrfToken),
      ),
    );

    const statuses = results.map((res) => res.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status === 401)).toHaveLength(4);
  });

  it('allows only one concurrent POST /api/auth/reset-password to succeed', async () => {
    const testAgent = agent(appInstance);
    const { email } = await registerUser(testAgent, { email: 'concurrent-reset@example.com' });
    const csrf = await getCsrf(testAgent);

    const forgot = await testAgent
      .post('/api/auth/forgot-password')
      .set('x-csrf-token', csrf)
      .send({ email })
      .expect(200);
    const resetToken = forgot.body.resetToken as string;
    expect(resetToken).toBeTruthy();

    const csrfCookie =
      cookieValue(await testAgent.get('/api/auth/csrf').expect(200), CSRF_COOKIE) ?? csrf;

    const results = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        request(appInstance)
          .post('/api/auth/reset-password')
          .set('Cookie', `${CSRF_COOKIE}=${csrfCookie}`)
          .set('x-csrf-token', csrfCookie)
          .send({ token: resetToken, password: `NewPassword${idx}!` }),
      ),
    );

    const statuses = results.map((res) => res.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status === 400)).toHaveLength(4);
  });

  it('allocates unique sequential INV-* numbers under concurrent POST /api/invoices including legacy users and higher manual numbers', async () => {
    const authAgent = agent(appInstance);
    const { response: regRes } = await registerUser(authAgent, {
      email: 'concurrent-inv@example.com',
    });
    const userId = regRes.body.user.id as string;
    const client = await createClient(authAgent);
    const csrf = await getCsrf(authAgent);

    const invoicePayload = {
      client: client.id,
      project: 'Concurrent batch',
      issueDate: '2026-02-01',
      dueDate: '2026-02-15',
      items: [{ description: 'Sprint', quantity: 1, ratePaise: 50_000, gstRate: 18 }],
      gstMode: 'intra',
      notes: '',
      signature: 'Owner',
      status: 'open',
    };

    // 1. 6 simultaneous creations on fresh user -> INV-1001 .. INV-1006
    const batch1 = await Promise.all(
      Array.from({ length: 6 }, () =>
        authAgent.post('/api/invoices').set('x-csrf-token', csrf).send(invoicePayload),
      ),
    );
    expect(batch1.every((res) => res.status === 201)).toBe(true);

    const numbers1 = batch1.map((res) => res.body.invoice.number as string).sort();
    expect(numbers1).toEqual([
      'INV-1001',
      'INV-1002',
      'INV-1003',
      'INV-1004',
      'INV-1005',
      'INV-1006',
    ]);

    // 2. Legacy user missing nextInvoiceSeq -> does NOT issue INV-1, continues from INV-1007
    await UserModel.updateOne({ _id: userId }, { $unset: { nextInvoiceSeq: 1 } });

    const batch2 = await Promise.all(
      Array.from({ length: 4 }, () =>
        authAgent.post('/api/invoices').set('x-csrf-token', csrf).send(invoicePayload),
      ),
    );
    expect(batch2.every((res) => res.status === 201)).toBe(true);

    const numbers2 = batch2.map((res) => res.body.invoice.number as string).sort();
    expect(numbers2).not.toContain('INV-1');
    expect(numbers2).toEqual(['INV-1007', 'INV-1008', 'INV-1009', 'INV-1010']);

    // 3. Manual higher invoice number INV-1020 -> auto sequence jumps past INV-1020
    const manualRes = await createInvoice(authAgent, client.id, { number: 'INV-1020' });
    expect(manualRes.status).toBe(201);

    // Force stale nextInvoiceSeq below manual INV-1020 to exercise collision + sync recovery
    await UserModel.updateOne({ _id: userId }, { $set: { nextInvoiceSeq: 1020 } });

    const nextAfterManual = await authAgent
      .post('/api/invoices')
      .set('x-csrf-token', csrf)
      .send(invoicePayload);
    expect(nextAfterManual.status).toBe(201);
    expect(nextAfterManual.body.invoice.number).toBe('INV-1021');
  });

  it('computes multi-page totals on GET /api/invoices and GET /api/invoices/summary', async () => {
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'aggregates@example.com' });
    const client = await createClient(authAgent);

    // Each invoice: 100_000 subtotal + 18% intra GST = 118_000 totalPaise
    // Create 12 invoices (> 10 per page):
    // 4 paid, 4 open (future due), 3 open (past due), 1 draft
    const specs: Array<{ status: 'paid' | 'open' | 'draft'; issueDate: string; dueDate: string }> = [
      ...Array.from({ length: 4 }, () => ({
        status: 'paid' as const,
        issueDate: '2026-01-05',
        dueDate: '2026-01-20',
      })),
      ...Array.from({ length: 4 }, () => ({
        status: 'open' as const,
        issueDate: '2026-01-10',
        dueDate: '2099-12-31',
      })),
      ...Array.from({ length: 3 }, () => ({
        status: 'open' as const,
        issueDate: '2020-01-01',
        dueDate: '2020-01-10',
      })),
      {
        status: 'draft' as const,
        issueDate: '2026-01-12',
        dueDate: '2026-01-27',
      },
    ];

    for (const spec of specs) {
      const res = await createInvoice(authAgent, client.id, spec);
      expect(res.status).toBe(201);
    }

    const perInvoiceTotal = 118_000;
    const expectedTotals = {
      billedPaise: 12 * perInvoiceTotal,
      collectedPaise: 4 * perInvoiceTotal,
      openPaise: 4 * perInvoiceTotal,
      pastDuePaise: 3 * perInvoiceTotal,
    };

    const page1 = await authAgent.get('/api/invoices?page=1&limit=10').expect(200);
    expect(page1.body.invoices).toHaveLength(10);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 12,
      totalPages: 2,
    });
    expect(page1.body.counts).toEqual({
      all: 12,
      draft: 1,
      open: 4,
      paid: 4,
      pastDue: 3,
    });
    expect(page1.body.totals).toEqual(expectedTotals);

    const summary = await authAgent.get('/api/invoices/summary').expect(200);
    expect(summary.body).toEqual({
      collectedPaise: expectedTotals.collectedPaise,
      openPaise: expectedTotals.openPaise,
      pastDuePaise: expectedTotals.pastDuePaise,
    });
  });

  it('returns 200 ok when DB is connected and 503 degraded when DB is disconnected', async () => {
    const okRes = await request(appInstance).get('/api/health').expect(200);
    expect(okRes.body).toMatchObject({
      status: 'ok',
      database: 'connected',
    });

    const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
      mongoose.connection,
      'readyState',
    );
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 0,
      writable: true,
      configurable: true,
    });

    const server = createServer((req, res) => {
      void apiHandler(req, res);
    });

    try {
      const degradedRes = await request(appInstance).get('/api/health').expect(503);
      expect(degradedRes.body).toMatchObject({
        status: 'degraded',
        database: 'disconnected',
      });

      // Verify serverless entry handler (server/api/index.ts) does not crash 500 when DB reconnect fails on /api/health.
      const connectSpy = vi
        .spyOn(dbConnect, 'connectDatabase')
        .mockRejectedValueOnce(new Error('DB unreachable'));

      const handlerRes = await request(server).get('/api/health').expect(503);
      expect(connectSpy).toHaveBeenCalledTimes(1);
      expect(handlerRes.body).toMatchObject({
        status: 'degraded',
        database: 'disconnected',
      });
    } finally {
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
      if (originalReadyStateDescriptor) {
        Object.defineProperty(mongoose.connection, 'readyState', originalReadyStateDescriptor);
      } else {
        delete (mongoose.connection as { readyState?: number }).readyState;
      }
    }
  });
});
