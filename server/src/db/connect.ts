import mongoose from 'mongoose';
import { env } from '../config/env.js';

let memoryServer: { getUri: () => string; stop: () => Promise<boolean> } | null = null;
let listenersRegistered = false;

export async function connectDatabase(uri = env.MONGO_URI): Promise<{ memoryFallback: boolean }> {
  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', true);

  if (!listenersRegistered) {
    listenersRegistered = true;

    mongoose.connection.on('error', (error) => {
      console.error('[db] MongoDB connection error:', error instanceof Error ? error.message : error);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('[db] MongoDB disconnected');
    });
  }

  const opts = {
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: env.NODE_ENV === 'production' ? 20 : 5,
    autoIndex: env.NODE_ENV !== 'production',
  };

  try {
    await mongoose.connect(uri, opts);
    return { memoryFallback: false };
  } catch (error) {
    if (env.NODE_ENV !== 'development') {
      throw error;
    }

    console.warn(
      '[db] Primary MongoDB connection failed in development; starting in-memory MongoDB fallback:',
      error instanceof Error ? error.message : error,
    );
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    await mongoose.connect(memoryServer.getUri(), opts);
    return { memoryFallback: true };
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function databaseStatus(): 'connected' | 'connecting' | 'disconnected' {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    default:
      return 'disconnected';
  }
}
