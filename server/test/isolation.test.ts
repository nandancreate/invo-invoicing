import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

describe('user data isolation', () => {
  it('never lets one user read or change another user’s clients', async () => {
    const ownerAgent = agent(appInstance);
    const intruderAgent = agent(appInstance);
    await registerUser(ownerAgent, { email: 'owner@example.com' });
    await registerUser(intruderAgent, { email: 'intruder@example.com' });

    const ownerClient = await createClient(ownerAgent, { name: 'Owner Client' });
    await createClient(intruderAgent, { name: 'Intruder Client' });

    const ownerList = await ownerAgent.get('/api/clients').expect(200);
    expect(ownerList.body.clients).toHaveLength(1);
    expect(ownerList.body.clients[0].name).toBe('Owner Client');

    const intruderList = await intruderAgent.get('/api/clients').expect(200);
    expect(intruderList.body.clients).toHaveLength(1);
    expect(intruderList.body.clients[0].name).toBe('Intruder Client');

    await intruderAgent.get(`/api/clients/${ownerClient.id}`).expect(404);
    const csrf = await getCsrf(intruderAgent);
    await intruderAgent
      .put(`/api/clients/${ownerClient.id}`)
      .set('x-csrf-token', csrf)
      .send({ name: 'Hijacked' })
      .expect(404);
    await intruderAgent
      .delete(`/api/clients/${ownerClient.id}`)
      .set('x-csrf-token', csrf)
      .expect(404);
  });

  it('never lets one user read, export, pay, update, or delete another user’s invoices', async () => {
    const ownerAgent = agent(appInstance);
    const intruderAgent = agent(appInstance);
    await registerUser(ownerAgent, { email: 'invoice-owner@example.com' });
    await registerUser(intruderAgent, { email: 'invoice-intruder@example.com' });

    const ownerClient = await createClient(ownerAgent, { name: 'Owner Client' });
    const intruderClient = await createClient(intruderAgent, { name: 'Intruder Client' });
    const created = await createInvoice(ownerAgent, ownerClient.id);
    expect(created.status).toBe(201);
    const invoiceId = created.body.invoice.id as string;

    await intruderAgent.get(`/api/invoices/${invoiceId}`).expect(404);
    await intruderAgent.get(`/api/invoices/${invoiceId}/pdf`).expect(404);
    const csrf = await getCsrf(intruderAgent);
    await intruderAgent
      .post(`/api/invoices/${invoiceId}/mark-paid`)
      .set('x-csrf-token', csrf)
      .expect(404);
    await intruderAgent
      .put(`/api/invoices/${invoiceId}`)
      .set('x-csrf-token', csrf)
      .send({
        client: intruderClient.id,
        project: 'Stolen',
        issueDate: '2026-02-01',
        dueDate: '2026-02-20',
        items: [{ description: 'Stolen work', quantity: 1, ratePaise: 1, gstRate: 18 }],
        gstMode: 'none',
      })
      .expect(404);
    await intruderAgent
      .delete(`/api/invoices/${invoiceId}`)
      .set('x-csrf-token', csrf)
      .expect(404);

    const intruderList = await intruderAgent.get('/api/invoices').expect(200);
    expect(intruderList.body.invoices).toHaveLength(0);

    const forbiddenCreate = await createInvoice(intruderAgent, ownerClient.id);
    expect(forbiddenCreate.status).toBe(400);

    const ownerInvoice = await ownerAgent.get(`/api/invoices/${invoiceId}`).expect(200);
    expect(ownerInvoice.body.invoice.project).toBe('Product design retainer');
    expect(ownerInvoice.body.invoice.status).toBe('open');
  });
});
