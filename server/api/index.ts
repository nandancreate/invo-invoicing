import type { IncomingMessage, ServerResponse } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/db/connect.js';

let connectPromise: Promise<unknown> | null = null;
const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const isHealth = req.url?.split('?')[0] === '/api/health';
  const state = mongoose.connection.readyState;

  if (state === 0 || state === 3) {
    if (!connectPromise) {
      connectPromise = connectDatabase().finally(() => {
        connectPromise = null;
      });
    }
  }

  if (connectPromise && (state === 0 || state === 2 || state === 3)) {
    try {
      await connectPromise;
    } catch (error) {
      if (!isHealth) throw error;
      console.error(
        '[api] Database unavailable during health check:',
        error instanceof Error ? error.message : error,
      );
    }
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
