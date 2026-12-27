import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/connect.js';
import { seedDemoWorkspace } from './db/seed.js';
import { UserModel } from './models/user.js';

async function main() {
  const { memoryFallback } = await connectDatabase();
  console.log(
    memoryFallback ? '[db] In-memory MongoDB connected (dev fallback)' : '[db] MongoDB connected',
  );

  if (memoryFallback && (await UserModel.countDocuments()) === 0) {
    await seedDemoWorkspace();
  }

  const app = createApp();
  const server = createServer(app);

  server.listen(env.PORT, () => {
    console.log(`[api] Invo API listening on http://127.0.0.1:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[api] Failed to start:', error);
  process.exit(1);
});
