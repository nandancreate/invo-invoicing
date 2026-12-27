import type { IncomingMessage, ServerResponse } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/db/connect.js';

let connectPromise: Promise<unknown> | null = null;
const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (mongoose.connection.readyState !== 1) {
    if (!connectPromise) {
      connectPromise = connectDatabase().finally(() => {
        connectPromise = null;
      });
    }
    await connectPromise;
  }
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
