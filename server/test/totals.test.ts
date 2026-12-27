import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { calculateInvoiceTotals } from '../src/lib/money.js';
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
} from './helpers.js';

const appInstance = app();

beforeAll(connectTestDatabase);
afterAll(disconnectTestDatabase);
beforeEach(clearDatabase);

describe('invoice total calculations', () => {
  it('calculates rounded line totals and splits intra-state GST', () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: 2, ratePaise: 10_000, gstRate: 18 },
        { quantity: 1.5, ratePaise: 3_333, gstRate: 18 },
      ],
      'intra',
    );
    expect(totals).toEqual({
      subtotalPaise: 25_000,
      cgstPaise: 2_250,
      sgstPaise: 2_250,
      igstPaise: 0,
      taxPaise: 4_500,
      totalPaise: 29_500,
    });
  });

  it('uses IGST for inter-state invoices and no tax when GST mode is none', () => {
    expect(calculateInvoiceTotals([{ quantity: 1, ratePaise: 100_000, gstRate: 18 }], 'inter')).toEqual({
      subtotalPaise: 100_000,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 18_000,
      taxPaise: 18_000,
      totalPaise: 118_000,
    });
    expect(calculateInvoiceTotals([{ quantity: 1, ratePaise: 100_000, gstRate: 18 }], 'none')).toEqual({
      subtotalPaise: 100_000,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      taxPaise: 0,
      totalPaise: 100_000,
    });
  });

  it('ignores client-supplied totals and recalculates server-side', async () => {
    const testAgent = agent(appInstance);
    await registerUser(testAgent);
    const client = await createClient(testAgent);

    const response = await createInvoice(testAgent, client.id, {
      items: [
        { description: 'Design', quantity: 2, ratePaise: 10_000, gstRate: 18 },
        { description: 'Build', quantity: 1.5, ratePaise: 3_333, gstRate: 18 },
      ],
      totalPaise: 1,
      subtotalPaise: 1,
      taxPaise: 1,
      gstMode: 'intra',
    });
    expect(response.status).toBe(201);

    expect(response.body.invoice.subtotalPaise).toBe(25_000);
    expect(response.body.invoice.cgstPaise).toBe(2_250);
    expect(response.body.invoice.sgstPaise).toBe(2_250);
    expect(response.body.invoice.totalPaise).toBe(29_500);
  });

  it('derives past due from the due date and stores only open/paid/draft statuses', async () => {
    const testAgent = agent(appInstance);
    await registerUser(testAgent);
    const client = await createClient(testAgent);

    const created = await createInvoice(testAgent, client.id, {
      issueDate: '2000-01-01',
      dueDate: '2000-01-10',
      status: 'open',
    });
    expect(created.status).toBe(201);

    expect(created.body.invoice.status).toBe('open');
    expect(created.body.invoice.pastDue).toBe(true);

    const pastDueList = await testAgent.get('/api/invoices?status=past_due').expect(200);
    expect(pastDueList.body.counts.pastDue).toBe(1);
    expect(pastDueList.body.invoices).toHaveLength(1);

    const paid = await testAgent
      .post(`/api/invoices/${created.body.invoice.id}/mark-paid`)
      .set('x-csrf-token', await getCsrf(testAgent))
      .expect(200);
    expect(paid.body.invoice.status).toBe('paid');
    expect(paid.body.invoice.pastDue).toBe(false);

    const openList = await testAgent.get('/api/invoices?status=open').expect(200);
    expect(openList.body.invoices).toHaveLength(0);
  });
});
