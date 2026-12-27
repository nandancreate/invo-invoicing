import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';

export type TestAgent = ReturnType<typeof request.agent>;

let mongo: MongoMemoryServer | undefined;

export async function connectTestDatabase() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('ledgerly_test'));
}

export async function disconnectTestDatabase() {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
}

export async function clearDatabase() {
  const collections = await mongoose.connection.db?.collections();
  for (const collection of collections ?? []) {
    await collection.deleteMany({});
  }
}

export function app(): Express {
  return createApp();
}

export function agent(appInstance: Express): TestAgent {
  return request.agent(appInstance);
}

export async function getCsrf(agentInstance: TestAgent): Promise<string> {
  const response = await agentInstance.get('/api/auth/csrf').expect(200);
  return response.body.token as string;
}

export async function registerUser(
  agentInstance: TestAgent,
  overrides: { name?: string; email?: string; password?: string } = {},
) {
  const csrf = await getCsrf(agentInstance);
  const payload = {
    name: overrides.name ?? 'Aarav Mehta',
    email: overrides.email ?? `user-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`,
    password: overrides.password ?? 'Password123!',
    businessName: 'Paper Kite Studio',
  };
  const response = await agentInstance
    .post('/api/auth/register')
    .set('x-csrf-token', csrf)
    .send(payload)
    .expect(201);
  return { response, csrf, password: payload.password, email: payload.email };
}

export function cookiesFrom(response: request.Response): string[] {
  const cookie = response.headers['set-cookie'];
  if (!cookie) return [];
  return Array.isArray(cookie) ? cookie : [cookie];
}

export function cookieValue(response: request.Response, name: string): string | undefined {
  const cookie = cookiesFrom(response).find((entry) => entry.startsWith(`${name}=`));
  return cookie?.split(';')[0]?.split('=').slice(1).join('=');
}

export async function createClient(
  agentInstance: TestAgent,
  overrides: Record<string, unknown> = {},
) {
  const csrf = await getCsrf(agentInstance);
  const payload = {
    name: 'Northstar Labs',
    email: 'accounts@northstar.test',
    phone: '+91 99000 11111',
    address: 'Bengaluru, Karnataka',
    website: 'northstar.test',
    gstin: '29ABCDE1234F1Z5',
    state: 'Karnataka',
    ...overrides,
  };
  const response = await agentInstance
    .post('/api/clients')
    .set('x-csrf-token', csrf)
    .send(payload)
    .expect(201);
  return response.body.client as { id: string; name: string };
}

export async function createInvoice(
  agentInstance: TestAgent,
  clientId: string,
  overrides: Record<string, unknown> = {},
) {
  const csrf = await getCsrf(agentInstance);
  const payload = {
    client: clientId,
    project: 'Product design retainer',
    issueDate: '2026-01-10',
    dueDate: '2026-01-25',
    items: [{ description: 'Design services', quantity: 1, ratePaise: 100_000, gstRate: 18 }],
    gstMode: 'intra',
    notes: '',
    signature: 'Aarav Mehta',
    status: 'open',
    ...overrides,
  };
  return agentInstance
    .post('/api/invoices')
    .set('x-csrf-token', csrf)
    .send(payload);
}

export { request };

