import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/db/connect.js';

let connectPromise: Promise<unknown> | null = null;
const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!connectPromise) {
    connectPromise = connectDatabase().catch((err) => {
      connectPromise = null;
      throw err;
    });
  }
  await connectPromise;
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
